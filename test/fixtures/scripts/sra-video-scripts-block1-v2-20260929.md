# SRA video scripts: 1 October to 17 December

v2, 29 September 2026. Fact gate against corrections/suse-sra.md. Fixed: SER-01 now says the on-screen figure is an AWS estimate, SER-11 no longer frames EKS access as two mechanisms, PER-02 and PER-04 state the authentication limit instead of claiming the same capability, and every disqualification names SUSE Rancher Prime (rule of 2026-09-21). Publication dates re-paired to the live Calendar on 29 September.

Thirteen scripts. Every video scheduled in the first two months of the blog run that did not already
have one. The six anchor videos, ANC-01 to ANC-06, are scripted in the document "Videos from the blog
Do you really need more than EKS? An honest answer". The long demo, CMP-01, has its own script and
packaging document.

## Rules every script here follows

No intro. No channel throat-clearing. The first line states what the video is.

Every claim traces to a published or drafted post. Where a script needs something no post carries, it
says so instead of filling it in.

Change originates in Git or the command line on screen. Interfaces confirm and orient, they are never
shown as the place a change starts.

Terminal and interface text large enough to read on a phone.

The standard product facts, unchanged in every script that needs them. SUSE Rancher for AWS manages
Amazon EKS clusters only: not self managed Kubernetes on EC2, not EKS Anywhere, not other clouds, not
on premises. $168 per month for a base of 24 managed vCPUs, then $7 per additional managed vCPU. EKS
and EC2 costs are billed by AWS. There is a 30 day free trial.

## CMP-02. The question every EKS user asks me

**60 to 90 s. Talking head. Publishes 8 October.**
**Source:** the anchor, opening three paragraphs.

**0:00**

> "Someone at an AWS event asked me whether he needed a management layer on top of EKS, or whether he was about to be sold something he did not need. He ran three clusters."

**0:12**

> "It is the question I get most, and almost nobody answers it honestly, because the honest answer sometimes is no."

**0:25**

> "Here is the distinction I gave him. EKS runs clusters. Managing a fleet of them is a different layer, with different problems. Whether he needed that layer had very little to do with how good EKS is."

**0:45**

> "It had almost everything to do with how many people and how many environments were touching those three clusters."

**0:58** No answer. Question in the comments.

> "So before anyone tells you what to buy. How many clusters do you run, and how many people need access to them? That is where this actually gets decided."

## CMP-03. What breaks when you hit EKS cluster #3

**60 to 90 s. Talking head, one number on screen. Publishes 1 October. The post went live on 25 September.**
**Source:** Managing multiple EKS clusters: why cluster #3 is the wall.

**0:00** Straight into the arithmetic the post opens with.

> "Do this before you decide anything. Count the people on your team who need access to a cluster. Multiply by the number of clusters you run."

**0:15** The product of those two numbers appears on screen as the viewer's own figure, not ours.

> "That result is how many access decisions somebody on your team is maintaining by hand today."

**0:28**

> "Now add one cluster and run it again. Nothing broke. The number just moved, and it moved by the size of your team rather than by one."

**0:45**

> "That is what cluster three is. Not a limit, not a failure. The point where the work stops scaling with clusters and starts scaling with clusters times people."

**0:58**

> "Nobody notices the day it changes, because every individual grant still takes five minutes."

## CMP-04. I asked 10 SREs how they handle RBAC across 5 clusters

**60 to 90 s. Talking head with three answers on screen. Rides the 12 November post.**
**Source:** original. The framing comes from EKS RBAC across multiple clusters, the answers do not
exist yet.

**Before recording:** ten real answers, collected and anonymised. Without them this is not the video,
and a fabricated version of it would be worse than not making it.

**0:00**

> "I asked ten people who run more than three EKS clusters how they actually handle access across them. Not what the docs say. What they do."

**0:15** Three answers on screen, one at a time, quoted and unattributed.

**0:45**

> "Nobody described a system. Everybody described a habit that used to work."

**0:55**

> "If you run five clusters, which of those three is you?"

## CMP-05. How long does a developer wait for cluster access?

**60 to 90 s. Talking head. Rides the 19 November post.**
**Source:** Self-service Kubernetes on EKS: getting developers off the ticket queue.

**0:00** The situation, exactly as the post opens it.

> "Something is failing in staging. A developer needs to look at the pods in one namespace, right now. The only people who can grant that are the two engineers with admin on the cluster. One is on holiday. The other is in a meeting."

**0:20**

> "The problem is not that access is hard to grant. Each one takes five minutes."

**0:30**

> "The problem is that every grant needs the same small group of people. So the queue grows with every cluster and every team, and it is longest exactly when something is on fire."

**0:50** No answer. Question in the comments.

> "How long does it take at your place, from asking to looking at the pods? I want the real number, not the SLA."

## CMP-06. What is your EKS bill hiding?

**60 to 90 s. Screen capture with narration. Rides the 29 October post.**
**Source:** Your EKS cluster runs out of pods before it runs out of CPU.

**0:00** Dashboard on screen. CPU reserved 30 percent, memory 32 percent.

> "This cluster has plenty of room by every number a person normally looks at."

**0:12** The deployment.

> "Twelve replicas of a tiny application, on two nodes. Six started."

**0:22** The six Pending pods.

> "Six stayed Pending. Same moment, same screen, CPU at 30 percent."

**0:35**

> "The cluster was full. Just not of the thing anyone was watching. On EKS with the VPC CNI, a node holds a fixed number of pods, and that ceiling is set by the instance type, not by how much work the pods do."

**0:52**

> "Your bill shows you CPU and memory. The thing that stopped your deployment is not on it."

## SER-01. The price is on screen three, next to Finish

**60 s. Screen capture, no cuts. Rides the 8 October post.**
**Source:** The EKS create wizard has three screens, and the last one is the bill.

**0:00** Thesis first, over the first wizard screen.

> "I have built a lot of Kubernetes clusters from a lot of consoles. Almost none of them told me what AWS was going to charge me before I pressed the button."

**0:15** Screens one and two, quickly. Name, version, networking, node sizing.

> "Nothing unusual so far. This part every console does."

**0:30** Screen three. Hold on the monthly figure beside the Finish button.

> "This is the part worth showing. An estimate of the monthly AWS cost, on screen, next to Finish, while you can still change your mind. The screen says it is rough, and it leaves out data transfer and storage."

**0:42** Change the node size. The number moves.

> "And it moves when you move the thing that makes it move."

**0:52**

> "Creating an EKS cluster is not the interesting part. Everything creates EKS clusters. Knowing roughly what AWS will charge before you commit is."

## SER-11. Who has admin on every cluster, right now?

**45 s. Talking head. Rides the 12 November post.**
**Source:** EKS RBAC across multiple clusters: the problem that compounds quietly.

**0:00**

> "Here is a question you should be able to answer in under five minutes. Who has admin on every one of your EKS clusters, right now?"

**0:12**

> "Not who you gave it to. Who holds it today."

**0:20**

> "On EKS that answer lives inside each cluster, in the aws-auth ConfigMap, in access entries, or in both, depending on the cluster's authentication mode. And on a cluster still on the ConfigMap, the person who created it holds admin without being written down anywhere you can list."

**0:36**

> "Which means the answer is not slow to find. It is not there."

## SER-07. It asks for an IAM role before it asks for a password

**60 s. Screen capture. Rides the 1 October post.**
**Source:** The first thing SUSE Rancher for AWS asks you for is not a password.

**0:00** The first screen after subscribing.

> "You subscribed on AWS Marketplace, the 30 day clock is running, and you log in expecting a dashboard."

**0:12**

> "Instead it asks you for something most SaaS never asks for. An IAM role inside your own AWS account."

**0:24**

> "Which feels like friction. It is the opposite. It is the product telling you up front that it works inside your account rather than around it."

**0:38**

> "It is also the step that decides whether your first ten minutes take ten minutes or three days, because the person who can approve that role is often not the person doing the trial."

**0:52**

> "So before you start the clock, find out who that person is."

## SER-02. What it builds in your AWS account, and what it removes

**5 min, mid form. Screen capture plus the CloudFormation console. Publishes 12 November, the week after the 5 November post.**
**Source:** What SUSE Rancher for AWS builds in your AWS account, and what it removes.
**Audience:** the person who has to approve the role, not the person who wants the product.

**0:00 to 0:30. Who this is for**

> "Somebody on your platform team wants to try a SaaS product that manages EKS, and it is asking for an IAM role in your account. You are the person who has to say yes. This is for you, and it is five minutes."

**0:30 to 1:15. The short version, stated before the detail**

Everything built for a cluster carries that cluster's name. It is anchored on three CloudFormation
stacks per cluster, with the EKS cluster and its node group beside them. It goes away when the
cluster is deleted.

Say plainly that the rest of the video is one of those three claims at a time, with the console open.

**1:15 to 3:00. The stacks, on screen**

Open CloudFormation. Show the three stacks for one cluster, named after it. Walk the resources. Do
not summarise what is on screen, read the screen.

**3:00 to 4:15. The role, slowly**

This is the part the video exists for. The role is what is actually being approved. Show its trust
policy and its permissions, and say what each one is for in the shape a reviewer asks it: what can
this assume, from where, and to do what.

**4:15 to 5:00. Deletion**

Delete the cluster. Show the stacks going. Name anything that survives, if anything does, because a
reviewer will find it later and the video loses if they find it first.

Close on the scope line, because a mixed estate reviewer should stop here:

> "This manages Amazon EKS clusters. Not self managed Kubernetes on EC2, not EKS Anywhere, not other clouds, not on premises. For a mixed estate, SUSE Rancher Prime is the one to look at."

**Before recording:** the IAM paragraph in the post is not signed off. Record the role section last,
after it is.

## SER-03. Six pods started. Six stayed Pending

**60 s. Screen capture, no narration over the reveal. Rides the 29 October post.**
**Source:** Your EKS cluster runs out of pods before it runs out of CPU.

Same evidence as CMP-06, opposite construction. CMP-06 opens on the bill and is for the person who
pays. This one opens on the terminal and is for the person who deployed.

**0:00** The commit. Twelve replicas.

**0:08** `kubectl get pods`. Six Running, six Pending. No voiceover.

**0:18** `kubectl describe` on one Pending pod. The reason on screen.

**0:30** Cut to the dashboard. CPU 30 percent, memory 32 percent.

> "At that exact moment."

**0:42**

> "Two nodes. The pod ceiling per node comes from the instance type, and it is the number that ran out."

**0:52**

> "Capacity is not one number. It is whichever of them you hit first, and it is rarely the one on the dashboard."

## PER-03. Against doing nothing

**90 s. Talking head. Rides the 25 November post.**
**Source:** Three ways to run several EKS clusters, the by-hand branch, plus the anchor's none-or-one
split.

**0:00**

> "This is the case for not buying anything. Made properly, because most people making it are selling something."

**0:15**

> "If you run one cluster, or two that one team touches, doing it by hand is correct. The work fits in the heads of the people doing it. Every tool you add is a tool you then own."

**0:35**

> "And you already know the counter argument, which is that it does not scale. That is true and it is also useless, because nobody decides based on it."

**0:50** The line where it stops holding.

> "Here is where it actually stops. Not at a cluster count. At the first time somebody asks you a question about your own estate and you cannot answer it from memory."

**1:10**

> "Who has admin everywhere. What is running where. Which environments have drifted. If you still answer those from memory, keep doing it by hand."

**1:22**

> "If you answer them by going and looking, three times, you already built a process. You just did not write it down."

## PER-02. Against the platform you built yourself

**7 min, mid form. Talking head plus a whiteboard or a repo on screen. Publishes 3 December, the week after the 25 November post.**
**Source:** Three ways to run several EKS clusters, the build-your-own-layer branch.
**The trap:** if it reads as mocking what they built, it is lost. They built it because it was the
right call at the time.

**0:00 to 0:45. Recognition, not a pitch**

Name the list out loud, because the viewer will recognise their own repo in it. Cluster inventory.
Version reporting across clusters. Policy checks in CI. A script that grants access. GitOps
templates that get copied into each new cluster.

> "If you run more than two clusters, some version of that list exists at your place. Somebody wrote it, it works, and it was the right thing to do."

**0:45 to 2:00. What it cost to get here, honestly**

Do not guess. Ask the viewer to price it with their own numbers, the way the post asks the reader to.
Who wrote it, how long it took, who is the only person who understands the access script.

**2:00 to 4:00. The part that is never priced**

The maintenance, which is where the argument actually lives. Every EKS version bump. Every new
cluster. The day the person who wrote it leaves. The fact that it has no tests because it was never
meant to be a product.

State the honest finding from the research without dressing it up: teams who built this describe it
as a product nobody approved a roadmap for.

**4:00 to 5:30. The comparison**

Two operating models. Do not claim the product does more, and say the one thing it does not do today:
single sign-on and LDAP are not available in the current release, so external authentication and
Rancher groups do not work. If their layer ties access to an identity provider, that matters. Claim
the difference is who maintains it, and price the product side plainly: $168 per month for a base of 24 managed vCPUs,
then $7 per additional managed vCPU, EKS and EC2 billed separately by AWS.

**5:30 to 6:30. When keeping yours is right**

Required section, and it is not a concession. If your estate is not all EKS, keep yours or look at SUSE Rancher
Prime, because this product cannot serve you. If your layer does something specific to your business, keep it. If the
people who maintain it want to, that is a real reason too.

**6:30 to 7:00. Close**

> "The question is not whether what you built is good. It is whether you want to keep being the vendor for it."

## PER-04. Self-hosted Rancher against SRA

**5 min, mid form. Two environments side by side. Publishes 17 December, the week after the 10 December post.**
**Source:** SUSE Rancher for AWS or self-managed Rancher: which one you actually need.
**Needs:** a self-hosted Rancher instance, shown honestly.

**0:00 to 0:30. The disqualifier first**

Straight in with the post's own opening, because half the audience can stop watching at 30 seconds
and that is a good outcome.

> "If any of your clusters are not Amazon EKS, you want SUSE Rancher Prime, which you run yourself, and you can stop here with a clear answer. SUSE Rancher for AWS manages Amazon EKS clusters only. Not AKS, not GKE, not on premises, not self managed Kubernetes on EC2, not EKS Anywhere."

**0:30 to 1:00. For everyone still here**

> "If every cluster you run and every cluster you plan to run is EKS, both options do the fleet job, with one difference to know first: SUSE Rancher for AWS does not offer single sign-on or LDAP in the current release. After that, the choice comes down to one question. Do you want to operate the management plane yourself, or not?"

**1:00 to 3:00. The same task, both ways**

Pick one task and do it in both. Not a feature tour. The honest version is an upgrade, because that
is where the two operating models actually differ.

**3:00 to 4:15. Who is paged**

The part nobody demos. On the self-hosted side the management cluster is yours: you patch it, you
back it up, you upgrade it, and it joins the on-call rotation. Say that this is a real trade plenty of
teams make happily, and mean it.

**4:15 to 5:00. Close**

> "Same fleet job, two operating models. Pick the one whose failure mode you want to own."
