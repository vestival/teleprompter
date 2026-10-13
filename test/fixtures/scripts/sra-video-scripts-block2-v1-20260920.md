# SRA video scripts: the day 2 set

Four scripts, all cut from posts that are already drafted. They cover the Fleet and day 2 material
that sits after the first two months of the run.

Same rules as the first block. No intro, no throat-clearing, the first line states what the video is.
Every claim traces to a drafted post. Change originates in Git or the command line on screen, the
interface confirms. Terminal and interface text large enough to read on a phone.

Scope line, unchanged wherever it is needed. SUSE Rancher for AWS manages Amazon EKS clusters only:
not self managed Kubernetes on EC2, not EKS Anywhere, not other clouds, not on premises.

## SER-06. The first attempt at handing Helm to Fleet fails

**90 s. Screen capture with narration. Rides the Helm adoption post.**
**Source:** Handing a hand-installed Helm release to Fleet, and why the first attempt fails.

The whole video is the failure and the one line that fixes it. Do not cut the failure short, it is the
reason anyone watches.

**0:00** Installed Apps on screen, two applications side by side.

> "Two applications on the same cluster. One says Managed, because a file in Git owns it. The other says nothing, because its owner is somebody's memory."

**0:12**

> "Every team adopting GitOps has that second application. Serving traffic, installed by hand months ago, and you do not want to delete it and redeploy."

**0:24** The fleet.yaml on screen. Same chart, same version, same release name, same namespace.

> "So you describe it in Git and point Fleet at it. Fleet does not install a second copy, which is right. It runs a Helm upgrade on the release that is already there. And the upgrade fails."

**0:38** The conflict error, held on screen long enough to read.

> "Server-side apply will not hand a field to a new owner unless it is told to. The fields Git wants belong to the field manager from the manual install."

**0:52** Revisions 14, 15, 16 ticking past.

> "Fleet retries. Three revisions in about a minute, all failing the same way, while the application carries on serving its original values. Nothing broke. Nothing converged either."

**1:05** The fix, one key.

> "One line. force, true, in the Helm block."

**1:15** The commit, then revision 18.

> "Thirty-two seconds later: deployed, two pods with the values from Git, Fleet labels on the resource, and the application sitting next to the ones Fleet installed itself. It never went down."

**1:28**

> "The failed attempts in between cost nothing but retries. Which is the point. Try this on something that matters, and the first attempt failing is the expected result, not the emergency."

**Before recording:** the post notes that nothing in the interface names the conflict. Show that too
if the ninety seconds allow, otherwise leave it to the post.

## SER-05. What Delete actually deletes

**75 s. Screen capture. Rides the Continuous Delivery deletion post.**
**Source:** What deleting a Git repository in Continuous Delivery actually deletes.

**0:00** The delete dialog on screen, exactly as it reads.

> "You are attempting to delete the Git Repo legacy-web-adoption. Cancel, or Delete."

**0:10**

> "Reading that, most people conclude they are removing a pointer. The application keeps running, the link goes away, and if it was a mistake you add the repository back."

**0:22** Confirm. Then the cluster, read live.

> "The Deployment, gone. The Service, gone. The entry under Installed Apps, gone. Both Helm release revisions, gone. No pods in the namespace, no release history to roll back to."

**0:38** Hold.

> "Deleting the repository object deletes the applications it deployed, on every cluster it targeted. The link and the workload are the same thing."

**0:48** The sharper half.

> "And that application did not start life in Git. It was installed by hand first, then handed over. The original revision from the manual install was still in the history. It went too. Fleet does not distinguish between what it installed and what it adopted."

**1:03** The setting.

> "There is a checkbox that changes all of this. Always keep resources, step 4 of the create wizard, off by default, and not mentioned anywhere in that delete dialog. It is a decision taken weeks earlier by whoever created the repository."

**1:18**

> "Turn it on and the workload survives. It also keeps Fleet's label and still reads Managed, with nothing managing it. So you protect the application and quietly get a second problem."

## SER-08. Your staging does not match prod. Here is the diff

**60 s. Screen capture, no voiceover over the reveal. Rides the config drift post.**
**Source:** Config drift on three clusters: what you see, what you do not, and what it costs later.

**0:00**

> "Somebody scaled a deployment at 2am to stop the paging. The incident ended. Nobody wrote it down."

**0:12** The scale, on the imported production cluster. 2 replicas to 4.

**0:20** The bundle goes Modified and stays there. No correction.

> "Self-healing is off by default, and with it off Fleet does not repair anything. It writes the best drift report in the product."

**0:30** The condition message on screen, held.

> "The cluster, the resource, and the value Git wants. Not out of sync. Not a diff you go and compute. The field and the desired value, in the condition, on the repository page."

**0:42** The turn.

> "Two settings, two different products. Self-healing on is a cluster that repairs itself and tells you nothing. Off is a monitor that tells you exactly what a human changed and waits for you."

**0:52**

> "Neither is wrong. Picking one per repository, on purpose, is the part teams skip."

**Not in this video:** the finding that drift blocks the next deployment. It is the stronger material
and it needs more than sixty seconds, so it gets its own piece rather than a rushed thirty seconds
here.

## SER-04. 45 percent full on a cluster with nothing on it

**45 s. Screen capture. Rides the first view post.**
**Source:** The first thing you see when an EKS cluster lands.

**0:00** The cluster goes Active. Straight to the dashboard.

> "Nothing deployed, nothing installed, nothing configured. The first screen already has an opinion about your nodes."

**0:10** The capacity row, held.

> "CPU reserved, 13 percent. Memory, 5 percent. Pods, 10 of 22."

**0:20** The Nodes page. One node at 55 percent of its pod limit.

> "Twenty-two pods across two nodes is eleven each, and eleven is not a Kubernetes number. It is an EC2 one. With the default VPC CNI every pod takes a real VPC address, so the ceiling comes from the instance type. A t3.small allows 11. A t3.medium, 17."

**0:32**

> "Which means about a dozen slots left once the system pods are in. Plenty for a first application. Not much for a real one. And you will hit that limit long before CPU."

**0:42**

> "If you do, the fix is a bigger instance type or prefix delegation on the CNI. Not more CPU."

**Before recording:** Spot picks from the pool, so the instance type that comes up may differ from
the run in the post. Read the Nodes page on the day and use the number on screen, never the number
written here.
