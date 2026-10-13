# Videos from the blog: ideas and scripts

Six videos, all derived from "Do you really need more than EKS? An honest answer". Two long form, four shorts of one minute.

Every line spoken in these scripts traces back to a paragraph in the published post. Nothing here introduces a claim, a number or a capability the blog does not already make. Where a script needs something the blog does not cover, it is marked as a gap rather than filled in.
One exception, added in v2: where a later ruling retired a claim the post still carries, the script
follows the ruling and not the post.

Shared rules for all six: no intro, no channel throat-clearing, the first line states what the video is. Terminal and UI text large enough to read on a phone.

## What the blog gives us

The source material, section by section, so every idea below can be traced.

| Blog section | What it contains | Used by |
|---|---|---|
| Opening | AWS event, three EKS clusters, the direct question, run versus manage, four minutes | L1, S1 |
| What EKS gives you | Control plane, node groups and Fargate, IAM, VPC CNI, ELB, ECR, EBS and EFS, per-cluster add-ons | L1 |
| Where it stops | Per-cluster visibility, cluster-local RBAC, policy drift, no self-service, per-cluster cost, cluster sprawl | L1, S2 |
| Diagram caption | EKS works vertically, fleet problems run horizontally | L1, S1 |
| The part that actually decides it | Self-hosted Rancher means running a management cluster, and the real question is what it costs to run | L1, S4 |
| When it pays off | The six triggers, and the none-or-one versus two-or-more split | L1, S2 |
| What SUSE Rancher for AWS is | SaaS, EKS-only scope, import existing clusters, Fleet, Rancher Manager, RBAC with SSO, AI assistant on Amazon Bedrock, t-shirt sizing, pricing, Marketplace | L1, L2, S3 |
| The honest close | One cluster no, three depends on people not number, import two clusters, an afternoon is enough | L1, L2 |

Two items in that table no longer hold. The post's SSO sentence and its "built on Amazon Bedrock"
phrasing were both retired after it published. The scripts below use the corrected wording. The
post itself was corrected and re-verified by Victor on 29 September.

## Long form

### L1. Do you really need more than EKS? An honest answer

**Length:** 10 min. **Format:** talking head plus the diagram, no product demo.
**Source:** the whole post, in the post's own order.
**Why it works as video:** the blog answers a question people actually ask out loud. The video is Victor answering it the way he answered it at the event.

The one thing this video must not become is a product tour. SRA appears in the last third and only after the argument has been made.

#### Script

**0:00 to 0:30. The question, verbatim from the opening**

> "At an AWS event recently, someone asked me a question I get constantly. He ran three Amazon EKS clusters, and he wanted to know, plainly, whether a management layer on top was worth it, or whether he was about to be sold something he did not need."

> "I did not pitch him. I gave him the distinction I actually believe in. EKS runs clusters. Managing a fleet of them is a different layer with different problems. Whether he needed that layer had very little to do with how good EKS is, and almost everything to do with how many people and environments were touching those three clusters."

> "By the end of the conversation he had his answer, and it took about four minutes. This is the longer version."

**0:30 to 2:00. What EKS gives you**

Start with what is genuinely good, because a lot of content on this topic skips it.

Cover, from the post: the managed Kubernetes control plane that AWS patches, upgrades and keeps available. Managed node groups and Fargate. Integration with IAM for identity, VPC CNI for networking, ELB for ingress, ECR for images, EBS and EFS for storage. Add-ons like CoreDNS, kube-proxy and the VPC CNI, managed per cluster.

Close the section on the post's line:

> "EKS was designed to run one Kubernetes cluster in AWS, well. It does that."

**2:00 to 4:00. Where it stops**

Five gaps, in the post's order. One sentence each, no elaboration beyond what the post says.

Visibility is per cluster, so answering what is running where means switching contexts and stitching the picture together in your head. RBAC is cluster-local by design, and there is no native layer that says this person is a viewer everywhere and an admin in staging only. Policy drifts, so staging and production diverge quietly until something breaks or an auditor finds it. Self-service does not exist, so every access request routes through whoever holds cluster-admin. Cost is visible per cluster, not across the fleet.

> "None of this is a flaw in EKS. EKS is infrastructure. Fleet operations sit on a different layer, and the moment you cross into that layer the problem becomes yours to solve."

**4:00 to 4:30. The diagram**

Put the layer diagram on screen and say its caption:

> "EKS works vertically, one cluster at a time. The problems that come with a fleet run horizontally across all of them."

**4:30 to 6:00. The part that actually decides it**

The turn the post makes, and the reason this video is not a pitch.

> "Once you accept that the cluster sprawl problem is real, you go looking for something to solve it. Most options answer the question by handing you a new thing to operate. Install Rancher yourself and you now run a management cluster. You patch it, you back it up, you upgrade it, and it joins the on-call rotation. For teams that want full control, that trade is worth making, and plenty of them make it happily."

> "But it means the real question is not do I need a management layer. Past two clusters, most teams eventually do. The question is what getting one costs you to run."

**6:00 to 7:15. The six triggers**

Read all six from the post. More than one cluster and more than one team touching them. Copying RBAC or policy config between environments by hand. Developers opening tickets to get cluster access. Being asked who has admin on every cluster and not being able to answer in five minutes. Not being able to say what is running where in under a minute. Seeing cost per cluster but not waste across the fleet.

Then the split, as the post states it: none or one and EKS on its own is doing the job today, come back when the next cluster lands. Two or more and you are already paying for the missing layer, in hours rather than dollars.

**7:15 to 9:00. What SUSE Rancher for AWS is**

Scope first, because the post puts it first.

> "It manages Amazon EKS clusters. That is the scope. Self-managed Kubernetes on RKE, EKS Anywhere, other clouds and on-prem clusters are outside it, and if that is your shape then SUSE Rancher Prime, the self-hosted Rancher, is the better fit."

Then what the post lists: SaaS with no control plane for you to deploy, patch or upgrade. Importing existing EKS clusters, which is what most people need because these are teams with clusters already in production, not greenfield. Fleet, described as the post describes it, Rancher's GitOps engine that you point at a Git repository and it keeps every cluster you choose in sync with what is in there. Rancher Manager. Centralized RBAC, so a person's role is set once for the fleet instead of cluster by cluster. An AI assistant, powered by Amazon Bedrock. T-shirt sizing of your clusters to approximate cost.

Say the RBAC limit out loud rather than leaving the trial to reveal it:

> "One thing to be straight about. Single sign-on and LDAP are not available in the current release, so external authentication and Rancher groups do not work today. If connecting this to your identity provider on day one is the deal breaker, that is worth knowing before the trial rather than during it."

Pricing, flat and factual: $168 per month for a base of 24 managed vCPUs, then $7 per additional managed vCPU. EKS and EC2 costs are billed by AWS. There is a 30 day free trial. Bought on AWS Marketplace, billed to the AWS account you already have, and it may count toward eligible AWS commitments, depending on the customer's agreement.

**9:00 to 10:00. The honest close**

> "For one cluster, EKS on its own is the right answer and I would tell you so."

> "For three, it depends much less on the number than on how many people touch them, how many environments you keep in sync, and how long it takes you to answer a question about access. That is what I told the person at the event, and he left able to make the call himself, which was the point."

> "If that list landed for you, import two clusters and see what the single view tells you. An afternoon is enough to know."

**Gap to close before recording:** the blog as sent has no Marketplace link. The video needs the correct 30 day listing URL in the description, and the same link belongs back in the post.

### L2. Import two clusters and see what the single view tells you

**Length:** 10 to 12 min. **Format:** screen recording with narration.
**Source:** the last line of the post, plus the import and Fleet paragraphs.
**Why it works as video:** the post ends with an instruction. This video carries it out, and nothing else. The post says an afternoon is enough to know, so the video is the afternoon.

#### Script

**0:00 to 0:30. The instruction, then the end state**

> "The post this comes from ends with a line: import two clusters and see what the single view tells you, an afternoon is enough to know. So that is what this is. Two EKS clusters that already exist, imported, and then the honest answer to whether the single view was worth it."

Show the finished fleet view for about eight seconds, then go back to the start.

**0:30 to 1:30. The starting position**

Two EKS clusters already running real workloads. State plainly that nothing is being rebuilt, because the post's own framing is that these are teams with clusters already in production, not greenfield.

Ask the question the post asks, on camera, the hard way: what is running where. Switch contexts. Let it be as tedious as it is.

**1:30 to 5:00. Import, uncut**

Import the first cluster start to finish without cuts. If a step is slow, let it be slow and talk over it. The uncut version is the proof, and speeding it up would answer a different question than the one viewers have.

Import the second.

**5:00 to 6:30. The single view**

Go back to the question from minute one and answer it in one screen.

> "Same question. What is running where. Here."

**6:30 to 9:00. Fleet**

Introduce it the way the post does, outcome first, name second:

> "The other thing I have been running against it is deploying to more than one cluster without doing it more than once. Fleet is Rancher's GitOps engine. You point it at a Git repository and it keeps every cluster you choose in sync with what is in there."

Then, from the post: this is where the multi-cluster story stops being a diagram and starts being useful, because you apply the same manifests across clusters from one place instead of cluster by cluster.

Show one commit landing on both clusters.

**9:00 to 10:00. The scope, before anyone buys the wrong thing**

Same paragraph the post leads its product section with. Amazon EKS clusters, that is the scope, and if the fleet is mixed then SUSE Rancher Prime, the self-hosted Rancher, is the better fit.

**10:00 to 11:00. Was it worth the afternoon**

Answer honestly on camera. The post promises an afternoon is enough to know, so the video has to deliver a verdict rather than a pitch.

Close on the post's own close: for one cluster, EKS on its own is the right answer.

**Gaps to close before recording:** two EKS clusters with real workloads plus a third to import on camera. A Git repo with a manifest that is legible on screen. The correct Marketplace listing URL for the description.

## Shorts, one minute each

Each comes from a different paragraph, so the four do not overlap. Each stands on its own and pays off inside itself. None of them exists to send anyone to the blog or to a longer video.

### S1. The question at the AWS event

**Source:** the opening three paragraphs.

**0:00** Straight in, no setup.

> "Someone at an AWS event asked me whether he needed a management layer on top of EKS, or whether he was about to be sold something he did not need. He ran three clusters."

**0:12**

> "I did not pitch him. I told him the distinction I actually believe in. EKS runs clusters. Managing a fleet of them is a different layer, with different problems."

**0:30** Diagram on screen.

> "EKS works vertically, one cluster at a time. The problems that come with a fleet run horizontally across all of them."

**0:45**

> "So whether he needed that layer had very little to do with how good EKS is. It had almost everything to do with how many people and environments were touching those three clusters."

**0:55**

> "That took four minutes and he left able to make the call himself."

### S2. The six questions

**Source:** the "When it pays off" section.

**0:00**

> "Six questions. Count the ones you answer yes to."

**0:05** On screen as a checklist, read at pace.

> "More than one cluster, and more than one team touching them. You copy RBAC or policy config between environments by hand. Developers open tickets to get cluster access. Someone asks who has admin on every cluster and you cannot answer in five minutes. You cannot say what is running where in under a minute. You can see cost per cluster but not waste across the fleet."

**0:40**

> "None or one of those, EKS on its own is doing the job today. Come back to it when the next cluster lands."

**0:50**

> "Two or more, and you are already paying for the missing layer. In hours rather than dollars."

### S3. Who should not buy this

**Source:** the scope paragraph in "What SUSE Rancher for AWS is".

**0:00**

> "This is a vendor telling you who should not buy the product."

**0:08**

> "SUSE Rancher for AWS manages Amazon EKS clusters. That is the scope."

**0:18**

> "Self-managed Kubernetes on RKE, EKS Anywhere, other clouds, on-prem. All outside it. If your fleet is mixed, this is not your tool, and SUSE Rancher Prime is the better fit."

**0:38**

> "If EKS is your platform and you plan to keep it that way, the narrowness is the whole point. It is what lets this be a service you consume rather than a system you run."

**0:55**

> "Narrow is not a limitation here. It is the trade."

### S4. The trade nobody mentions

**Source:** "The part that actually decides it".

**0:00**

> "Everyone will sell you a management layer. Almost nobody tells you what it costs to run one."

**0:10**

> "Install Rancher yourself and you now operate a management cluster. You patch it. You back it up. You upgrade it. And it joins the on-call rotation."

**0:28**

> "For teams that want full control that trade is worth making, and plenty of them make it happily. It is a real choice, not a mistake."

**0:40**

> "But it means the real question was never do I need a management layer. Past two clusters, most teams eventually do."

**0:50**

> "The question is what getting one costs you to run."

## Order I would record in

1. **S3**, who should not buy this. Nothing to set up, and a vendor disqualifying its own buyers is the most unusual thing on this list.
2. **S4**, the trade. Same production cost, and it is the argument the whole blog turns on.
3. **S1** and **S2**, which need no environment either.
4. **L1**, the full argument. Talking head plus the diagram, no demo, so it can be recorded before any environment work.
5. **L2**, the afternoon. Needs the clusters and the repo, so it goes last.

The first four shorts and L1 need no tenant work at all. Only L2 does.

## Claims that must not appear

None of these are in the blog, and none of them should reach a script.

SUSE Observability, SUSE Application Collection, virtualization, storage and security are not part of SRA. The AI feature is an AI assistant, powered by Amazon Bedrock, and Amazon Q is never named. "Built on" and "runs on" are overstatements: two strings establish which service hosts the model, and nothing more. Right sizing, spot instance optimisation and idle workload detection are unverified, and the confirmed cost capability is t-shirt sizing of clusters. No savings percentages, since the IDC figures are Rancher Prime data. Never "simpler Kubernetes".

### Retired on 20 September 2026

Four claims in the 17 August version were retired by later rulings. The published post was corrected afterwards,
verified 29 September, and they stay listed so nobody reintroduces them from an older copy.

v3, 29 September 2026: the three disqualification lines name SUSE Rancher Prime instead of bare
self-hosted Rancher, rule of 2026-09-21. Nothing else changed.

1. **SSO.** "Centralized RBAC that plugs into whichever SSO provider you already run" is wrong. Single
   sign-on and LDAP are not available in the current release, so external authentication and Rancher
   groups do not work today. Centralized RBAC itself stands.
2. **Committed spend.** Not "can be applied if it is available". The approved wording is "may count
   toward eligible AWS commitments, depending on the customer's agreement".
3. **Pricing.** Never "metered hourly", and never a per hour figure. The line is "$168 per month for a
   base of 24 managed vCPUs, then $7 per additional managed vCPU. EKS and EC2 costs are billed by AWS.
   There is a 30 day free trial."
4. **Bedrock.** "Built on" is retired. "Powered by Amazon Bedrock" is the ceiling.
