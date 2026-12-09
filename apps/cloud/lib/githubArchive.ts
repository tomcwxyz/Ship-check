import type { GitCommit } from "./gitProviders";
export const MAX_PRIVATE_ARCHIVE_BYTES=20_000_000;
const headers={accept:"application/vnd.github+json","x-github-api-version":"2022-11-28","user-agent":"Ship-Check"};
function apiOptions(token:string):RequestInit{return {headers:{...headers,authorization:"Bearer "+token},redirect:"error",cache:"no-store",signal:AbortSignal.timeout(8000)};}
function repositoryId(commit:GitCommit):string{
  const {repository,sha}=commit;
  if(repository.provider!=="github"||repository.host!=="github.com"||!/^[1-9][0-9]{0,15}$/.test(repository.repositoryId)||!/^[a-f0-9]{40}$/.test(sha))throw new Error("Invalid repository snapshot.");
  return repository.repositoryId;
}
function safeRedirect(location:string|null):URL {
  if(!location)throw new Error("GitHub archive unavailable.");
  let target:URL;
  try{target=new URL(location);}catch{throw new Error("GitHub archive unavailable.");}
  if(target.origin!=="https://codeload.github.com"||target.username||target.password||target.hash)throw new Error("GitHub archive redirect rejected.");
  return target;
}
async function boundedZip(response:Response,maxBytes:number):Promise<Buffer>{
  const length=response.headers.get("content-length");
  if(!response.ok||!response.body||(length!==null&&(!/^\d+$/.test(length)||Number(length)>maxBytes))) {
    await response.body?.cancel();
    throw new Error("GitHub archive unavailable or too large.");
  }
  const reader=response.body.getReader(); const chunks:Uint8Array[]=[];let bytes=0;
  try{
    while(true){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;
      if(bytes>maxBytes){await reader.cancel();throw new Error("GitHub archive exceeds the size allowance.");}
      chunks.push(value);
    }
  }finally{reader.releaseLock();}
  const archive=Buffer.concat(chunks,bytes);
  if(archive.length<4||archive.readUInt32LE(0)!==0x04034b50)throw new Error("GitHub did not return a valid ZIP snapshot.");
  return archive;
}
/** Token must be minted for exactly this authorised repository. Obtain the current
 * name from the immutable repository ID; verify size and ID before archive download.
 * Never forward the installation token to the signed codeload redirect.
 */
export async function fetchGithubArchive(commit:GitCommit,token:string,fetcher:typeof fetch=fetch,maxBytes=MAX_PRIVATE_ARCHIVE_BYTES):Promise<Buffer>{
  const id=repositoryId(commit);
  if(!Number.isSafeInteger(maxBytes)||maxBytes<4||maxBytes>MAX_PRIVATE_ARCHIVE_BYTES)throw new Error("Invalid archive limit.");
  try{
    const metadata=await fetcher("https://api.github.com/repositories/"+id,apiOptions(token));
    if(!metadata.ok)throw new Error("Repository unavailable.");
    const repo=await metadata.json() as {id?:number;full_name?:string;size?:number};
    if(String(repo.id)!==id||typeof repo.full_name!=="string"||!/^([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)$/.test(repo.full_name)||repo.full_name.split("/").some(x=>x==="."||x==="..")||typeof repo.size!=="number"||!Number.isFinite(repo.size)||repo.size<0||repo.size>20_000)throw new Error("Repository unavailable or too large.");
    const path=repo.full_name.split("/").map(encodeURIComponent).join("/");
    const redirect=await fetcher("https://api.github.com/repos/"+path+"/zipball/"+commit.sha,{...apiOptions(token),redirect:"manual"});
    if(redirect.status!==302)throw new Error("GitHub archive unavailable.");
    const target=safeRedirect(redirect.headers.get("location"));
    await redirect.body?.cancel();
    const download=await fetcher(target,{redirect:"error",cache:"no-store",signal:AbortSignal.timeout(30_000),headers:{"user-agent":"Ship-Check"}});
    return await boundedZip(download,maxBytes);
  }catch{
    // Fetch errors may contain a signed archive URL. Never expose or log them.
    throw new Error("GitHub snapshot could not be downloaded within the permitted limits.");
  }
}
