import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { verifiedIdentity, subjectHash } from "../../lib/neonAuth";
import { cloudDatabase,cloudRuntime } from "../../lib/cloudRuntime";
import { hasCloudSubscription } from "../../lib/entitlements";
import GithubRepositoryPanel,{type GithubParams} from "./GithubRepositoryPanel";
export const dynamic="force-dynamic";
export default async function GitHubRepositories({searchParams}:{searchParams:Promise<GithubParams>}) {
 const identity=await verifiedIdentity((await headers()).get("cookie"));
 if(!identity)redirect("/auth");
 const account=await cloudRuntime().historyService.resolveAccount({schemaVersion:"0.1",authSubjectHash:subjectHash(identity.id)});
 return <main className="cloud-shell">
 <header className="masthead"><a className="wordmark" href="/dashboard"><span className="wordmark-mark">✳</span><span>ship<span className="wordmark-slash">/</span>check</span></a><nav><a href="/dashboard">← All projects</a><a href="https://check.good-ship.co.uk">Free scans</a></nav></header>
 <GithubRepositoryPanel accountId={account.id} params={await searchParams} basePath="/github" subscriptionActive={await hasCloudSubscription(cloudDatabase(),account.id)}/>
 </main>;
}
