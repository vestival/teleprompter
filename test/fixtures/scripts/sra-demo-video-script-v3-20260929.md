# SRA long-form demo: packaging and script

v2, 21 September 2026. The August text carried three claims that later rulings retired, pricing,
committed spend and Bedrock, and it was silent on the authentication limit in the RBAC beat. All four
are corrected below. The wordings in "Before recording" are the ones to use.

v3, 29 September 2026: the scope beat names SUSE Rancher Prime instead of bare self-hosted Rancher,
rule of 2026-09-21. Nothing else changed.

Companion to the blog "Do you really need more than EKS? An honest answer." The blog argues the layer separation. This video shows it working, so it must not repeat the argument.

Assumption made because the angle was never settled: this is built only on what has actually been done hands-on in the tenant, which is importing existing EKS clusters and driving Fleet for GitOps. RBAC appears as an optional beat that can be cut without restructuring anything. If the RBAC work gets done before recording, promote beat 5 and the video gets stronger.

## The one goal

Get an EKS fleet that already exists into one control plane, and deploy across all of it from one place.

One goal, four obstacles on the way:

1. The clusters are already in production, so nothing can be rebuilt
2. Once imported, the fleet view has to actually answer "what is running where"
3. Deploying to three clusters cannot mean doing it three times
4. Knowing where this stops, so nobody buys the wrong thing

## Packaging

Written before the script, so the promise had to be named first.

### Titles

| # | Title | Chars | Angle |
|---|---|---|---|
| 1 | Deploy to 3 EKS clusters from one Git repo | 42 | Specific, names the payoff |
| 2 | One repo, three EKS clusters, one commit | 40 | Specific, rhythm |
| 3 | Import your production EKS clusters, live | 41 | Specific, brownfield |
| 4 | Three EKS clusters, one control plane | 37 | Before and after |
| 5 | I stopped switching kubectl contexts | 36 | Problem named, personal |
| 6 | What EKS does not do for your second cluster | 44 | Contrarian, mirrors the blog |
| 7 | Do you really need more than EKS? I tested it | 45 | Question, ties to the blog |
| 8 | EKS fleet management without running a cluster | 46 | Contrarian, the SRA wedge |

Ship number 1. It names the payoff, it is specific enough for a platform engineer to know whether it is for them, and it is the only one that promises something a viewer can verify by watching.

Numbers 5 and 6 are the strongest hooks but they promise a problem, and this video pays off with a demo. Save them for a piece that is actually about the problem.

### Thumbnails

**A. The context mess.** Screenshot of a terminal mid `kubectl config use-context`, several near-identical cluster ARNs, one clearly wrong. Text: "which cluster am I in?". Trigger: recognition, the daily indignity.

**B. One commit, three clusters.** A commit hash on the left, three cluster names on the right, three green checks. Text: "one commit". Trigger: curiosity gap, the viewer wants to know how.

**C. Split screen.** Three browser windows on the left, one fleet view on the right. Text: "3 clusters, 1 view". Trigger: contrast.

### Pair check

Ship title 1 with thumbnail A. The title carries the payoff, the thumbnail carries the pain, neither repeats the other, and both read in under a second on a phone.

Do not pair title 1 with thumbnail C. "Deploy to 3 EKS clusters" next to "3 clusters, 1 view" spends the whole surface saying the same thing twice.

## Before recording

- Two EKS clusters already running with real workloads on them, plus a third to import on camera. Nothing greenfield, because the point is brownfield.
- A Git repo with a manifest that is obviously the same in all three places, something visible in a browser so the result is legible on screen.
- Terminal font large enough to read on a phone. Most technical demos die here.
- Check the current AWS Marketplace listing URL before recording the close.

Claims that must not appear, because they are not part of SRA: SUSE Observability, SUSE Application Collection, virtualization, storage, security. Never name Amazon Q.

Three wordings are fixed and not open to paraphrase on the day:

- The AI feature is an AI assistant, powered by Amazon Bedrock. Not "built on", not "runs on".
- Pricing is "$168 per month for a base of 24 managed vCPUs, then $7 per additional managed vCPU. EKS and EC2 costs are billed by AWS. There is a 30 day free trial." No per hour figure, and never "metered hourly".
- Marketplace purchase "may count toward eligible AWS commitments, depending on the customer's agreement". Nothing stronger.

## Script

Timings are a shape, not a stopwatch. Target 8 to 10 minutes.

### 0:00 to 0:30. The title, then the promise paid

Open on the terminal, mid context switch. No face, no intro, no channel throat-clearing.

> "This is deploying to three EKS clusters from one Git repo. Here is what that looks like when it works, and then I will show you how to get there."

Cut straight to the end state for about eight seconds: one commit, three clusters updating. Then back.

> "Three clusters. One commit. Nobody touched a kubeconfig. If you run more than one EKS cluster, that is the whole video."

The promise is paid inside thirty seconds. Everything after this is earning it.

### 0:30 to 1:30. Why this is not free today

Show, do not argue. Three tabs, three contexts, the same question asked three times.

> "Right now, answering 'what is running where' means doing this. And it gets exactly one context worse every time somebody spins up another cluster."

State the honest boundary early, because it buys credibility for the rest:

> "EKS is not doing anything wrong here. It runs one cluster very well. Managing a fleet of them is a different job, and nothing in EKS was built to do it."

New promise introduced: "the fix is not another cluster to babysit."

### 1:30 to 3:30. Obstacle 1. Import what already exists

The most important beat, because it is the objection everyone has.

> "These clusters are in production. I am not rebuilding them and neither are you."

On screen: import an existing EKS cluster, start to finish, uncut. Do not speed this up. The uncut version is the proof.

Say the honest bit about time as it happens rather than hiding it in an edit. If a step takes a minute, let it take a minute and talk over it.

Land it:

> "That is a cluster that was already serving traffic five minutes ago, and it still is. Nothing about it changed except that I can now see it from here."

### 3:30 to 4:30. Obstacle 2. One view that answers the question

Go back to the question from beat 2 and answer it in one screen.

> "Same question as before. What is running where. Here."

Show workloads across all three. Resist touring the UI. One question, one answer, move on.

New promise: "this is the part that saves the visible time, but the next part is the one that changes your week."

### 4:30 to 6:30. Obstacle 3. Deploy once, land everywhere

The payoff the title promised.

> "Fleet is Rancher's GitOps engine. You point it at a Git repository and it keeps every cluster you choose in sync with what is in there."

On screen: the repo, the target group, one commit. Then all three clusters converging, live.

> "One commit. Three clusters. And when the fourth one arrives, it is the same commit."

That last line is the argument the whole video exists to make. Do not rush it.

### 6:30 to 7:30. Optional. Access without the ticket queue

Cut this entirely if the RBAC work has not been done in the tenant. Do not demo something not actually run.

If it is in: define a role once, apply it across the fleet, show what a developer sees and does not see. Roles set in one place and enforced across imported clusters is the claim, and it holds.

> "Defined once, enforced everywhere, revoked in one place. That is the part people usually solve with a spreadsheet."

Then answer the question this beat always raises, before a viewer has to ask it:

> "One limit worth saying out loud. Single sign-on and LDAP are not available in the current release, so external authentication and Rancher groups do not work today."

Nothing on screen may suggest otherwise: no identity provider in the demo, no group mapping, no
"plugs into your existing SSO". If that line cannot be said on camera, cut the beat rather than
leave the impression.

### 7:30 to 8:30. Where this stops

The beat most vendor demos skip, and the reason this one is worth trusting.

> "This manages Amazon EKS clusters. Only EKS. Not self-managed Kubernetes, not EKS Anywhere, not another cloud, not on-prem. If your fleet is mixed, this is not your tool, and SUSE Rancher Prime, which you run yourself, probably is."

> "And it is SaaS, so there is no management cluster for you to patch, back up and upgrade. That is the actual trade. You give up some control and you stop operating the thing that operates your clusters."

### 8:30 to 9:30. Cost, then the close

Keep it flat and factual. No pitch voice.

> "$168 per month for a base of 24 managed vCPUs, then $7 per additional managed vCPU. EKS and EC2 costs are billed by AWS. There is a 30 day free trial. You buy it on AWS Marketplace, so it lands on the AWS bill you already have, and it may count toward eligible AWS commitments, depending on your agreement."

Close on the honest note, matching the blog:

> "If you run one cluster, you do not need this and I would tell you so. If you run three and more than one team touches them, import two of them and see what the single view tells you. An afternoon is enough to know."

### Capture

End on the trial and the workshop, not on a subscribe ask.

> "Link to the trial and to the hands-on workshop below. If you would rather work through it with someone, the workshop is the better door."

If there is no list to capture into yet, the trial signup is the capture, and that is the link that must be tracked.

## What to check before publishing

- The Marketplace link goes to the 30 day SUSE Rancher for AWS listing, not the Prime listing and not the third-party one
- UTM on every link in the description, or none of this is measurable
- Somebody who has used the product watches it before it goes out, so every claim on screen is verifiable
- One written lesson after it publishes, applied to the next video. That is the whole feedback loop.
