# SRA video ideas v2, rebuilt on the interview evidence

v1 was written from the persona spreadsheet alone. This version is rebuilt on the 35 conversation records and the aggregated notes in `persona-presentation-20260817/`, which contain a Learning and content section that contradicts several choices in v1.

Participants are referenced by record ID only, matching the research's own anonymity rule.

## What the evidence changed

**Long form was the wrong centre of gravity.** The research implication is stated plainly: "Move technical proof into short form. Put the reason to keep watching in the first twenty seconds." A platform engineer running eighteen clusters put it as "My calendar is maintenance windows and incidents. I am not going to spend an evening on a webinar." (P09). v1 proposed six long-form videos and eight shorts. That ratio is backwards.

**The strongest complaint in the entire research is missing from v1.** "No comparison, no reason to look" is flagged as the single strongest complaint, with the recalled wording "Why would I bother if I do not know what I gain?" Practitioners will not evaluate anything without a comparison against what they already run. None of the eighteen ideas in v1 was a comparison.

**My read on interfaces was too crude.** v1 said UI-led proof kills the Operator personas. The records are more precise and more useful. A bank SRE: "The console gives me orientation, especially if I have not touched that service recently. I am comfortable with the command line. I simply use both." (P23). A platform engineer: the portal is useful "when somebody from a site calls and needs a shared visual reference. It is not where the desired state lives." (P09). Another: "A general Kubernetes UI would not become my main surface." (P28).

The rule is not "no UI". It is: **the interface can carry orientation, review and shared reference. It can never be shown as the place change originates.** Show the change coming from Git or the CLI, and use the interface to confirm it landed.

**Examples must be built on a mess.** "Most material assumes a clean environment and I do not have one." (P09). Every demo estate should be partially upgraded, mixed and slightly wrong.

**Lead with the outcome, name the feature later.** "Tell me the outcome, not the product. I do not care what the feature is called, I care whether it removes a maintenance window." (P09). The research also notes Fleet is known only to some specialists, so opening on the feature name loses people.

**Short technical content on personal feeds is an unserved channel.** "When I am not working I am on my phone like everyone else, so if something technical shows up there in a short format I will watch it. Nobody in marketing seems to believe that." (P23).

**AI plus coding agents is asked for and nobody is serving it.** "Some of my team live in Cursor and Claude Code now. If there were Kubernetes skills for those agents I would look at that immediately." (P09). The research separates this from an assistant inside a product interface. It is a distinct request.

**The real competitor is the layer they already built.** Two platform engineers independently described building cluster inventory, version reporting, policy checks and GitOps templates. One, asked whether that felt like building their own management product: "Yes, although nobody approved a product roadmap." (P28). That is the comparison they want, and it is more honest than any competitive matrix.

## The constraints this sets

1. Default to short. Long form has to justify itself, not the other way round.
2. Every piece must contain a comparison against something real, including doing nothing.
3. Change originates in Git or the CLI on screen. Interfaces confirm, orient and hand off.
4. The demo estate is messy on purpose.
5. Outcome in the title, feature name later or never.
6. Twenty seconds to earn the rest.

## Format mix

| Format | Share | Why |
|---|---|---|
| Shorts, 45 to 90s | About two thirds | Where the research says technical proof belongs |
| Mid form, 4 to 7 min | Most of the rest | Long enough for a real comparison, short enough to be watched |
| Long form, 10 min plus | Two at most | Only where the value is watching something unfold uncut |
| LinkedIn video, 2 to 3 min | Ongoing | The only channel the Head of Platform persona lists first |

## Comparisons. The missing category

This is the category v1 lacked entirely and the one the research demands most.

### C1. Fleet against the GitOps you already run
**Persona:** Platform Engineer, Release/GitOps engineer. **Format:** mid form, 6 min. **Level:** 300.
Same deployment to the same three clusters, done with what they already have, then done with Fleet. Time both. Name what does not improve.
**Evidence:** "Practitioners will not evaluate anything without a comparison against what they already run, for example Fleet against the tools already in place."
**The trap:** one platform engineer said they "build a small reproduction rather than trusting a generic comparison" (P28). So publish the repo. The comparison has to be reproducible or it is marketing.

### C2. Against the platform you built yourself
**Persona:** Platform Engineer, Head of Platform. **Format:** mid form, 7 min. **Level:** 200.
Cluster inventory, version reporting, policy checks, access scripts. What it costs to keep those alive versus buying the layer. Be honest that for some teams keeping them is correct.
**Evidence:** P28 and P09 both built exactly this list. "Yes, although nobody approved a product roadmap."

### C3. Against doing nothing
**Persona:** DevOps generalist. **Format:** short, 90s. **Level:** 100.
The honest case for staying on plain EKS, made properly, then the line where it stops holding.
**Evidence:** the research asks for comparison "including the option of doing nothing".

### C4. Self-hosted Rancher against SRA
**Persona:** Platform Engineer, Architect. **Format:** mid form, 5 min. **Level:** 200.
Same capability, two operating models. Who patches it, who is paged, what it costs in attention.
**Evidence:** the blog already makes this argument in text. Practitioners want it demonstrated.

## Shorts

All stand alone. None exists to send anyone to a longer video, per the rules file. Test a subset on personal-feed platforms, which the research flags as cheap and unserved.

| # | Short | Persona | Level | The comparison inside it |
|---|---|---|---|---|
| S1 | Same deploy, three clusters, two ways | Platform Engineer | 300 | Their tooling vs Fleet, timed |
| S2 | "Which cluster am I in?" | SRE | 200 | Context switching vs one query |
| S3 | The access request that took four days | App Developer, Head of Platform | 100 | Ticket queue vs scoped access |
| S4 | Your staging does not match prod. Here is the diff | Platform Engineer, SRE | 300 | Drift, shown not claimed |
| S5 | The second cluster is where it starts hurting | DevOps generalist | 100 | One cluster vs two |
| S6 | It only manages EKS. Who should not buy this | Architect, Platform Engineer | 100 | Scope, said out loud |
| S7 | What it costs on top of your EKS bill | DevOps generalist, Head of Platform | 100 | The real numbers, no pitch |
| S8 | You already built a management plane | Platform Engineer | 200 | Their scripts vs a product |
| S9 | The green tick that means nothing | Platform Engineer | 300 | Stale state vs reported uncertainty |
| S10 | Kubernetes skills for your coding agent | Platform Engineer, SRE | 300 | Agent with and without cluster context |

S9 comes from a specific and unusually sharp ask: "I need to know that a site has not reported for twelve hours, not a green state copied from the last check." (P09). Nobody in this market makes content about honest uncertainty in a fleet view.

S10 is the one with the clearest unserved demand and the least competition.

## Mid form

### M1. Import a messy estate, not a clean one
**Persona:** DevOps generalist, Platform Engineer. **Length:** 6 min. **Level:** 200.
Clusters on different versions, one with a stale config, one that has drifted. Import all of them.
**Evidence:** "Most material assumes a clean environment and I do not have one."

### M2. From a commit to three clusters, without opening a console
**Persona:** Platform Engineer, SRE. **Length:** 7 min. **Level:** 300.
Change originates in Git. The interface appears once, at the end, to confirm.
**Evidence:** "A general Kubernetes UI would not become my main surface." (P28)

### M3. Removing a maintenance window
**Persona:** Platform Engineer, Head of Platform. **Length:** 6 min. **Level:** 200.
Framed entirely as the outcome. The feature names arrive in the last minute or not at all.
**Evidence:** "I care whether it removes a maintenance window."

### M4. What we do not do
**Persona:** Architect, Platform Engineer, SRE. **Length:** 5 min. **Level:** 200.
The limits, named before anyone asks. EKS only. What is not included. Where self-hosted Rancher is the better answer.
**Evidence:** the research on trust: independent creators may be promoting or attacking for invisible reasons, while "the vendor is trusted on facts but expected to publish marketing", so honest technical material from SUSE "occupies a gap nobody is filling."

## Long form. Only two

### L1. The incident, uncut
**Persona:** SRE. **Length:** 12 to 15 min. **Level:** 300.
The only justification for length is watching something unfold without edits. A real failure, diagnosed across clusters.
**Caveat from the evidence:** the bank SRE reaches for Grafana and the console first for orientation, then the CLI for specifics (P23). Mirror that order or it will not read as real.

### L2. The workshop, self-paced
**Persona:** DevOps generalist, Platform Engineer. **Length:** as long as it takes.
The workshop package already exists. Recording it turns a live-only asset into an always-on one and gives every short somewhere to land.

## LinkedIn

### LI1. The toil arithmetic
**Persona:** Head of Platform. **Length:** 2 to 3 min.
Hours back per engineer per week, one number, one before and after. No unverified savings percentages, which the persona research names explicitly as a disqualifier.

## A routing problem worth naming

The two richest platform engineer conversations describe estates SRA cannot serve. One runs AKS plus RKE2 across factory sites (P09). The other runs GKE with EKS inherited through acquisitions (P28). Both have severe multi-cluster pain and neither is an SRA prospect, because SRA manages Amazon EKS only.

That matters for this plan in two ways. Content built on their pain will attract people the product cannot serve, so the scope line has to appear early in anything that uses these angles. And the same content, routed to Rancher Prime instead, serves a real audience. Decide the routing before recording, not after.

## What I would make first

1. **C1**, Fleet against the GitOps they already run, with the repo published. It answers the strongest complaint in the research and nothing else in the plan does.
2. **S6**, the disqualification short. One afternoon, and the trust finding says this is the gap nobody fills.
3. **S10**, Kubernetes skills for coding agents. Unserved, explicitly asked for, and it connects to work already in flight.
4. **M1**, the messy import. Confirmed hands-on and it fixes the clean-environment complaint directly.

## Not making

- Long-form product tours. The research is explicit that a half hour video is not watched unless the opening earns it, and a tour never does.
- Anything for the Procurement Operator, who the persona research says is not reachable through marketing.
- Anything for the Security reviewer as video. That effort belongs in documentation and trust pages.
- Any short whose job is to link to a longer video.
- Anything opening on a feature name.
- "Simpler Kubernetes", which appears in the "what not to say" list of three separate personas.
