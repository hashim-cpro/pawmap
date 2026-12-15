# PawMap: Purpose and Product Plan

*What the app is for, who it serves, what data it collects, and how it keeps volunteers coming back. This is not a technical plan. Researched 13 December 2026. Sources are at the end.*

---

## 1. The purpose in one sentence

**PawMap turns ordinary people's sightings of street animals into the evidence cities need to make streets safe for people and animals, and it shows every contributor what their report changed.**

Everything below follows from that sentence. A feature that doesn't help produce **useful evidence**, get **help to an animal**, or **show a contributor their impact** doesn't belong in the app.

PawMap is not a social network for pet lovers, and it is not only a lost-pet board. Those exist already. The gap is a **public, citizen-powered tool whose data is good enough for a city, an NGO, or a court to act on.**

---

## 2. Why this matters

### Worldwide

- Rabies kills about **44,000 to 59,000 people a year**. 99% of cases come from dogs, and about 40% of the victims are children. The UN agencies' **"Zero by 30"** plan aims to end these deaths by 2030.
- There are roughly **700 million dogs** in the world, and about **75% of them roam free**.
- What stops rabies is **vaccinating 70% of the dogs in each community**. Most programmes in Asia and Africa reach only 30 to 50%, and most cities **don't know their own coverage**.

### Pakistan

- **Bites are rising fast.** Sindh alone logged **285,000 dog bites in 2025** and more than **200,000 in the first nine months of 2026**. Punjab reported more than **500,000 bites** from 2024 to March 2026. Rabies deaths are estimated at about **1,000 a year**, and many are never counted.
- **There is no central registry** of bites or rabies deaths, and **no official count of dogs** in cities like Lahore. Estimates for Lahore range from 30,000 to more than 100,000.
- **The courts have outlawed culling.** The Lahore High Court did so in May 2025, and the Islamabad High Court permanently in May 2026. Both require neuter-and-vaccinate programmes instead. The Islamabad court also **ordered a dog-bite database and an animal-abuse registry**. Culling still happens and has led to contempt cases.
- **Public opinion is split.** A June 2026 Gallup Pakistan poll found that **most people support culling**, mainly out of fear of bites. Many others feed and protect street dogs.

**What this means for PawMap:** governments are legally required to run animal birth control and have no data to plan it or prove they're doing it. Citizens are afraid, angry, or caring, and have nowhere useful to put that energy. PawMap sits between the two.

### The same problem elsewhere

The same data model works with few changes in **India** (its 2023 ABC Rules and the Supreme Court's 2025–26 orders), **Turkey** (the 2024 stray law), **Bangladesh, Sri Lanka, Morocco, the Philippines, Thailand, Brazil and Romania**. These countries hold most of the world's free-roaming dogs. "Pakistan-first, global-ready" is a real market, not just a slogan.

---

## 3. The framing: it's about safe streets, not only dog lovers

Most of the public fears street dogs more than they love them. An app that speaks only to animal lovers will be dismissed as a lobby by the majority, and by the officials who answer to them. PawMap has to speak to both groups with one honest message:

> **"Safer streets for children and animals."**
> Vaccinated, neutered dogs mean fewer puppies, fewer bites and no rabies. Culling has failed for decades because new dogs move in. Data shows what works.

Messages for each audience:

| Audience | Main message | Secondary |
|---|---|---|
| Worried parents and residents | "Know where rabies risk is, and get the area vaccinated." | Reporting aggressive dogs gets a response |
| Animal lovers and feeders | "Your care counts and gets recognised." | Help reaches injured animals faster |
| Religious or values-driven people (optional, respectful) | Kindness to "every living being" (the hadith of the man who gave water to a thirsty dog); a vaccination record that keeps protecting a neighbourhood as ongoing good (sadaqah jariyah) | Review this wording with local scholars before using it |
| Students | Verified volunteer hours and a certificate that means something | Fieldwork skills |
| Officials | "Proof of compliance with the ABC policy and court orders, at almost no cost." | Lower bite treatment costs |
| Worldwide | The same "Zero by 30" and One Health language that WHO, WOAH and donors already use | |

---

## 4. Who PawMap serves

Seven types of user. The app has to serve the first two well, because they produce the data. The last four are why the data is worth producing.

| # | Who | What they want | What PawMap gives them | What they give PawMap |
|---|---|---|---|---|
| 1 | **Passer-by** (most users; about 73% will report once and never return) | "I saw an injured or scary dog. Who do I tell?" | A 15-second report with no sign-up, and a clear next step ("help is notified", or "what to do after a bite") | Incident reports and sightings |
| 2 | **Guardian**: feeders and caretakers who already look after a "patch" of streets | Recognition, help with vet costs, protection from hostile neighbours | Their patch's dogs listed by name, vaccination status, a feeder's badge, quick NGO contact | The best-quality ongoing data: individual dogs, litters, marks, health |
| 3 | **Surveyor**: trained volunteers, often students | Meaningful hours, skills, a team | Survey walks with clear steps, verified hour logs, certificates | Standard route counts, the data that turns into statistics |
| 4 | **Responder**: rescuers, NGOs, vets | Actionable, located cases without WhatsApp chaos | A case queue near them with exact location, photos, and an accept or resolve button | Outcomes, which close the loop for reporters |
| 5 | **ABC or vaccination team** (municipal or NGO) | Where to go next, and proof of work done | Low-coverage areas, litter hotspots, a log of what they've done | Vaccination and neuter records |
| 6 | **Official**: councils, provincial livestock and health departments, courts | Plan, budget, show compliance | Ward dashboard and exports (section 9) | Mandate, funding, legitimacy |
| 7 | **Researcher**: vet schools, public-health researchers | Clean data in standard formats | Aggregated open data, plus finer data under agreement | Validation, published credibility |

---

## 5. The core loop (the most important part of this plan)

Most citizen-reporting apps die because people report into a void. The strongest evidence for retention comes from FixMyStreet, a UK app for reporting street problems to councils. A study of about 400,000 users found that **people whose first report got fixed were around 55% more likely to report again.** Seeing a result is what brings people back.

```
 REPORT  ──►  CONFIRM  ──►  ACT  ──►  OUTCOME  ──►  TELL THE REPORTER
 (15 sec)    (others nearby   (responder   (treated, vaccinated,  (notification, photo,
              agree, or a      accepts)     neutered, adopted)     "your area is now 62%")
              trusted user
              verifies)
```

Every report must get **some** visible result, even when no one rescues the animal:

- **Injured animal:** "Ali from JFK Rescue accepted your case" → "Treated and released" with a photo.
- **Sighting:** "Your sighting helped confirm that Block C is 48% vaccinated. The next vaccination drive is scheduled here."
- **Bite:** immediate first-aid steps and the nearest rabies vaccine centre, then "Reported to the district rabies programme."
- **Culling or poisoning:** "Logged as evidence with a timestamp. 14 reports in this area this month were shared with [NGO or legal partner]."
- **Nothing happened yet:** say so honestly, e.g. "No responder in your area yet. Your report counts toward the case for one." A silent dead end is worse than this.

---

## 6. What data to collect, and why

The rule: **collect only what someone downstream will use.** Every field below is tied to the person who needs it. It's based on the International Companion Animal Management Coalition (ICAM) indicators, the international standard for measuring whether dog population programmes work, and on the method Mission Rabies uses to measure vaccination coverage.

### 6.1 Three ways to contribute, at three levels of effort

| Mode | Who | Time | What it's good for |
|---|---|---|---|
| **Quick report** | Anyone, no account needed | 10 to 20 sec | Emergencies, incidents, hotspots. Biased, so not used for statistics |
| **Animal profile** | Guardians | 1 to 2 min once, then seconds to update | Following known individual dogs over time; vaccination records; avoiding duplicate counts |
| **Survey walk** | Trained surveyors | 30 to 90 min | **The data that counts statistically**: dogs per km, % vaccinated, % neutered, welfare |

**Survey walks are what make PawMap different.** Rescue apps (Woofy in Pakistan, AnimalSathi in India, Istanbul's SemtPati) only collect emergencies. The Mission Rabies app collects good survey data but isn't open to the public. Nobody yet gives the public a way to do ICAM-standard counts.

### 6.2 Report types

1. **Sighting**: one animal or a group, seen while out
2. **Injured or sick animal**: needs help
3. **Bite or attack**: a person was bitten or threatened
4. **Possible rabies**: an animal showing warning signs (biting at things, drooling, paralysis, unusual aggression)
5. **Litter or puppies**: a sign of breeding, and a top priority for neutering teams
6. **Dead animal**
7. **Cruelty, poisoning or culling**: evidence
8. **Lost or found pet**: the app's current feature, kept but no longer the main one
9. **Working animal in distress**: donkeys, horses, cattle (Pakistan has about 6.2 million donkeys)

### 6.3 Fields: what to collect and who uses it

| Field | Quick report | Survey walk | Who uses it, and for what |
|---|---|---|---|
| Species (dog, cat, donkey or horse, cattle, other) | ✔ | ✔ | Everyone. Dogs first; the rest are a global differentiator |
| Count | ✔ | ✔ (one tap per animal) | Density, hotspots |
| Location and time | ✔ automatic | ✔ plus the GPS track of the route | Maps, dogs per km |
| Photo (location data stripped from the file) | optional | optional | Verification, duplicate checks, individual ID |
| **Vaccination or neuter mark** (ear-notch, collar, paint, tag) | ✔ one tap: seen / not seen / can't tell | ✔ | **Coverage estimate** (marked ÷ total seen), which is PawMap's most valuable number |
| Age (puppy, young, adult) | ✔ | ✔ | Breeding pressure |
| Sex, and whether a female is nursing | — | ✔ | Breeding pressure (nursing females mean neutering is behind) |
| Body condition (thin, ok, heavy) | — | ✔ (a 1–5 picture scale) | Welfare trend |
| Visible skin disease, injury, limping | ✔ (injury only) | ✔ | Welfare and rescue triage |
| Collar or obviously owned? | — | ✔ | Separating owned from community dogs; owned dogs count toward the 70% too |
| Behaviour (calm, fearful, aggressive) | ✔ for incidents | — | Bite-risk hotspots |
| Route ID, repeat number, weather, start and end time | — | automatic | What makes survey counts statistically valid |
| Case status and outcome | — | — | Closing the loop; response-time metrics |

**Things not to collect:** the reporter's home address; precise bite-victim medical details (those belong with hospitals; PawMap only records "a bite happened here" and the status of the biting animal); faces or number plates in photos (blur them).

### 6.4 Data quality: honest about what it is

- **Quick reports are not a census.** Ten people can report the same dog. Use them for hotspots and responses, never for "there are X dogs in Lahore."
- **Survey walks give the real numbers:** dogs per km of street, percentage marked, percentage nursing, body condition, all repeated on the same routes over time. ICAM and Edinburgh University's guidance both recommend **dogs per km as the indicator instead of a total population count.** Use it.
- **Matching photos of individual dogs** with AI is promising but not yet proven for street dogs. Use it only to *suggest* "is this the same dog?", with a person confirming.

---

## 7. What never to show publicly

Most of the public supports culling, and culling still happens illegally. **A precise public map of where dogs live and who feeds them works as a hit list.** This is the biggest way PawMap could cause harm.

| Data | Public | Logged-in volunteer | Vetted responder or official (signed agreement) |
|---|---|---|---|
| Dog locations | **Area level only** (hexagon or ward heatmap) | Approximate (blurred, as iNaturalist does for endangered species) | Exact |
| Injured-animal case | Area plus "help on the way" | Approximate | Exact |
| Feeder or guardian identity | **Never** | Never | Only with their consent |
| Reporter identity | **Never** | Their own reports only | Only if the reporter allows contact |
| Culling or cruelty reports | Area counts only | — | Exact, for NGOs and legal partners |
| Timing | Delayed or rounded | — | Real-time |

Also:
- **Anonymous reporting** must be possible, especially for cruelty and culling. Whistleblowers face retaliation.
- **Women's safety:** never show a reporter's live location, and never require anyone to go to a scene.
- **Photos:** remove the location data stored inside image files, on the phone if possible.
- **Laws:** Pakistan's Personal Data Protection Bill is still not law, but follow its model now: consent, collecting only what's needed, and a defined purpose. That also covers most of Europe's GDPR for global use.

---

## 8. The volunteer system: why people come back

### 8.1 What the research says

1. **Most people contribute once.** Across citizen-science projects, about 73% of contributors never return, and the top 10% produce 70 to 90% of the data. Design for **both** groups: a quick report that works with no sign-up, and real tools for the dedicated core.
2. **Seeing results is the strongest pull back** (FixMyStreet, about +55%). It matters more than any badge.
3. **Leaderboards increase how much people report, not how accurately.** They energise the top few and put off everyone else. They also invite cheating: eBird's leaderboards have shown impossible totals. In an app where reports send rescuers out, rewarding volume is dangerous.
4. **Paying people or giving material rewards for reporting** tends to weaken the motivation people came in with. Recognition is safer than rewards.
5. **The motivators that last** come from self-determination theory, the main psychology model of motivation: **autonomy** (my choice), **competence** (I'm getting good at this), **relatedness** (I belong to a team). Learning is the top motive among iNaturalist users at every level.
6. **Animal-rescue volunteers burn out.** Seeing suffering you can't fix causes real distress. The app must protect people's emotional wellbeing, not just extract data from them.

### 8.2 What this means for PawMap

**A. The main game is a collective goal, not individual rank.**

Every neighbourhood (ward, union council, or a hexagon outside Pakistan) has a **Safe Streets meter**:

```
 Gulberg III ─────────────────────────────
 Vaccinated   ███████████████░░░░░  58%  → target 70%
 Neutered     ████████░░░░░░░░░░░░  34%
 Surveyed     last walk 9 days ago
 Open cases   2 injured · 1 litter
```

Reaching 70% is a goal everyone shares, it comes straight from WHO guidance, and it's meaningful to a parent and to a feeder alike. **Celebrate when an area crosses 70%.** This is the leaderboard moment, and it belongs to the whole neighbourhood.

**B. Leaderboards, done safely.** The user asked for leaderboards, and they can work if they follow these rules:

| Do | Don't |
|---|---|
| **Area and team leaderboards**: "Most improved neighbourhoods", "Top university teams this month" | A single global ranking of individuals |
| Rank only **verified** contributions (confirmed by others or by a responder) | Count raw report volume |
| Rank on **survey km walked, verified sightings, cases resolved, new people brought in** | Rank on injured-animal, bite or cruelty reports. Never reward finding suffering |
| **Local or nearby views**: show you the 5 people ranked just above and below you | Show someone that they're #4,312 |
| **Opt-in**, with an anonymous display name option | Force everyone onto a public board |
| **Seasons** (monthly, plus drives such as World Rabies Day on 28 September) so newcomers can win | Permanent all-time boards that nobody can catch |

**C. A progression ladder that rewards judgement, not volume.** This is modelled on Waze, the navigation app, whose community editors move up ranks for mentoring and good judgement, not raw edit counts.

| Level | Name | How you get there | What it unlocks |
|---|---|---|---|
| 1 | **Spotter** | First report | Your report history, area meter |
| 2 | **Guardian** | Look after a patch for 30 days and register dogs | Dog profiles, the feeder badge, a direct line to NGOs |
| 3 | **Surveyor** | Short in-app training plus 1 survey walk checked by a mentor | Survey mode, logged volunteer hours |
| 4 | **Verifier** | High accuracy on past reports | Confirm or reject others' reports, see approximate locations |
| 5 | **Area Steward** | Chosen by an NGO or partner | Run your ward's drives, mentor surveyors, see exact locations under agreement |
| — | **Responder** (separate track) | Vetted rescuer, vet or NGO | Case queue |

**D. Badges for skill and impact, not grinding.** For example:
- *Mark Reader*: correctly identified 20 ear-notches (with a mini-lesson)
- *First Rescue*: an animal you reported got treated
- *Litter Finder*: a litter you reported got neutered as adults
- *70% Club*: an area you surveyed crossed 70%
- *Route Keeper*: surveyed the same route 4 seasons running

**E. Recognition that means something outside the app:**
- **Verified hour logs and certificates** signed jointly with partner NGOs or universities. Pakistani universities now require a Civics and Community Engagement course, and some set service-hour requirements (Habib University asks for 40 hours). Certificates should be shareable on LinkedIn.
- **A monthly "impact story"** in the app and on WhatsApp showing a dog that was rescued, vaccinated and is doing well, with the contributors' names (only if they opt in).
- **Thank-yous from people**: a responder can send a short "thank you" to the reporter. This works like kudos on Strava, the fitness app, which research found keeps people active.

**F. Habits without guilt.**
- **No daily streaks.** Injured animals don't appear every day, and a streak would push people to go looking for suffering.
- Use a **weekly "check your patch"** rhythm instead, with automatic grace weeks.
- **Plan campaigns**, because activity always peaks at launch and then fades: World Rabies Day, university semester starts, municipal vaccination drives, Eid (a time of giving).

**G. Emotional safety (built in, not an extra).**
- Graphic photos are **blurred until tapped**.
- An **"I can't help right now, pass it on"** button, with no guilt attached.
- **Show resolved cases alongside open ones**, so the map isn't only suffering.
- Mute categories such as "don't show me injury reports."
- Link to peer support for guardians and rescuers, and tell volunteers it's okay to step back.
- **Safety rules:** never approach an aggressive animal, and never confront people who are culling. Report from a safe distance.

**H. Use WhatsApp instead of competing with it.** Pakistan has about 100 million WhatsApp users, and neighbourhood groups already coordinate there. PawMap should:
- produce **shareable cards** (e.g. "Injured dog near Liberty Market. Can anyone help?" with a link)
- send a **weekly area digest** that's easy to forward
- let people **start a report from a WhatsApp link**

---

## 9. Outputs: what each stakeholder sees

### For city officials: the five numbers

1. **Roaming dogs per km of street**, by ward, with the trend over time
2. **Vaccination coverage (% marked)** by ward against the 70% target
3. **Neutering and vaccination done against plan**, and cost per dog
4. **Bites and possible-rabies reports** by ward per month
5. **Response time and resolution rate** for welfare cases, and **culling or poisoning reports** (accountability under the court rulings)

Plus exports in formats existing systems can import:
- **CSV and PDF** for court filings
- monthly counts by area in the format of the **Rabies Epidemiological Bulletin**, the free rabies surveillance platform from the Global Alliance for Rabies Control (GARC), used in more than 46 countries
- the same counts for **DHIS2**, the health-data system many national programmes run on

PawMap shouldn't try to replace government systems. It should **feed** them.

### For NGOs and responders
A case queue, team performance, area priorities (litters, low coverage), and impact reports they can show their own donors.

### For researchers
Aggregated open data (area by month) under **CC BY 4.0**, an open licence that only requires credit. Finer-grained data is shared under a data-sharing agreement with ethics approval.

### For the public
The neighbourhood Safe Streets meters, area heatmaps, success stories, and "what to do if bitten." **No exact dog locations.**

---

## 10. Pakistan-first, but built for anywhere

Nothing in PawMap's design should assume Pakistan. Pakistan is the **first configuration**:

| What changes by country | Pakistan setting | How it generalises |
|---|---|---|
| Area units | Union council / ward / district | Any administrative boundaries, with a hexagon grid as the fallback |
| Language | English, Urdu, **Roman Urdu** (typed Urdu in Latin letters) | Any language; no text baked into images |
| Species list | Dogs, cats, donkeys, cattle | Configurable (camels, monkeys, etc.) |
| Legal context | LHC and IHC rulings, Punjab ABC Policy 2021, ICT policy 2020 | A "local rules" page for each country |
| Emergency contacts | Indus Hospital rabies centres, Sindh 1093 helpline, ACF, JFK Rescue | A directory per city that partners maintain |
| Framing | Safe streets, plus optional faith framing | Safe streets plus local values |
| Phones and internet | Cheap Android phones, patchy data | Works offline, small app, light pages |

**Look and feel:** a clean, international, modern design. No flags or "Made in Pakistan" styling, and the brand name works in every language. Pakistani users get Urdu and local partners; a user in Istanbul or Nairobi sees their own.

---

## 11. Competitors and where PawMap fits

| Tool | What it does | What it lacks that PawMap offers |
|---|---|---|
| **Woofy** (Islamabad and Rawalpindi, 2026) | Rescue reports and volunteers | Population and vaccination data; only one city |
| **Mission Rabies app** (16 countries) | Professional vaccination and survey data | Not open to the public; no community features |
| **AnimalSathi, AnimApp, Let It Wag** (India) | Rescue dispatch | No population or coverage data |
| **SemtPati** (Istanbul city government) | Residents map their neighbourhood dogs | Runs in one city, with no standard indicators |
| **Petco Love Lost, PawBoost** (US) | Lost and found pets, matched by photo | Built around owned pets, not community animals |
| **iNaturalist** | Nature observations by the public | **Not a competitor, a model to copy**: its "research grade" verification, location blurring, and open data |

**Positioning:** *"iNaturalist for street animals, with a rescue button and a dashboard for cities."*

---

## 12. How it pays for itself

Civic apps survive when **an institution pays for the back office while the public app stays free**. FixMyStreet's charity sells a paid version to more than 40 UK councils. SeeClickFix, a US equivalent, was supported by more than 400 local governments and was then acquired.

1. **Free forever:** reporting, maps, and the volunteer system.
2. **Paid or funded tools for institutions:** city and provincial dashboards, compliance reports, data exports. Pitch: *"Prove compliance with the ABC policy and court orders."*
3. **Grants:** Dogs Trust Worldwide (its small grants cover non-UK, US or Irish groups), animal-welfare and rabies funders, Google.org challenges with a civic or AI theme. GARC is better approached as a **partner** than a funder.
4. **Corporate sponsors:** for example, "This ward's vaccination drive sponsored by [pet food brand or telecom company]." Boehringer Ingelheim, a vaccine maker, already funds rabies work in Pakistan with Indus Hospital.
5. **Donations to rescuers:** only to **vetted NGOs, or paid directly to vets against an invoice**. PawMap should never hold the money itself, because crowdfunding for rescued animals is full of fraud and recycled photos.

---

## 13. How we'll know PawMap is working

**Main measure:** **the share of areas covered by PawMap that have a recent survey and a known vaccination coverage figure.** This one number captures data, volunteers and usefulness together.

Supporting measures:

| Area | Measure | Healthy early target (assumption) |
|---|---|---|
| Closing the loop | % of reports that get a visible outcome | > 60% |
| Response | Median time for a responder to accept an injured-animal case | < 2 hours in pilot areas |
| Retention | % of first-time reporters who report again within 60 days | > 25% (beating the ~27% norm in citizen science) |
| The dedicated core | Active Surveyors and Guardians per pilot area | ≥ 10 |
| Data quality | % of reports confirmed by others or a responder | > 70% |
| Institutional value | Partners regularly using the dashboard or exports | 1 council plus 2 NGOs in year 1 |
| Harm | Incidents where PawMap data was misused | **Zero tolerance**; review any case |

---

## 14. Rollout (from a product view)

1. **Prove the loop in one place.** One neighbourhood or union council, one NGO partner, about 20 volunteers. Use quick reports and injured-animal cases, with outcomes reported back to reporters.
2. **Add survey walks.** Train volunteers through a university partner and start a baseline coverage map. This is the first "Safe Streets meter" moment.
3. **Show it to a council.** Present a six-week dashboard alongside the court-ordered requirements. Aim for a pilot agreement.
4. **Open recognition:** the level ladder, area leaderboards, certificates, WhatsApp cards. Run the first campaign on World Rabies Day (28 September 2027) or earlier, at the start of a university semester.
5. **Expand to other cities** (Lahore, Karachi, Islamabad), then **a first city abroad** (Indian, Turkish or Bangladeshi partners) to prove that the country settings work.

---

## 15. Assumptions to test with real people

These are educated guesses. Check them in pilot interviews before building too much around them:

- Will feeders register "their" dogs, or will fear of exposure stop them? (Probably only if privacy is guaranteed.)
- How many people prefer Roman Urdu to Urdu script? There's no data on this.
- Will students keep surveying after their required hours are done?
- Will responders actually update case outcomes? (Without that, the loop breaks.)
- Does the "safe streets" message win over people who are afraid of dogs?
- Which council or department is the first realistic buyer: a district's livestock department, a metropolitan corporation, or the Islamabad Capital Territory administration?
- Cats: no Pakistani data exists. Is there demand?

---

## Sources

**Rabies and dog populations**
- [WHO rabies fact sheet](https://www.who.int/news-room/fact-sheets/detail/rabies) · [Zero by 30 plan](https://www.who.int/publications-detail-redirect/9789241513838) · [WHO: vaccinating dogs](https://www.who.int/teams/control-of-neglected-tropical-diseases/rabies/vaccinations-and-immunization/veterinary-vaccines)
- [Global dog population review](https://pubmed.ncbi.nlm.nih.gov/31766746/) · [ICAM: "Are we making a difference?"](https://www.icam-coalition.org/wp-content/uploads/2017/03/Are-we-making-a-difference.pdf) · [Edinburgh CNR guide on assessing dog population management](https://www.ed.ac.uk/sites/default/files/atoms/files/cnr_assessing_dpm_and_impact_v1.2.pdf)
- [Hiby & Hiby 2017: indicators](https://pmc.ncbi.nlm.nih.gov/articles/PMC5575569) · [Mark-resight in Rajasthan](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC3163189/) · [Vaccinate-assess-move (Ranchi)](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC4696259/) · [Mission Rabies app study](https://pmc.ncbi.nlm.nih.gov/articles/PMC6062050) · [Humane World 2025 survey protocol](https://www.humaneworld.org/sites/default/files/docs/Free-roaming_dog_population_surveys_2025.pdf)
- [GARC Rabies Epidemiological Bulletin](https://rabiesalliance.org/resource/rabies-epidemiological-bulletin-brochure-en) · [Integrated Bite Case Management](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC7034360/)

**Pakistan**
- [Dawn: Sindh bite figures](https://www.dawn.com/news/2030218) · [Dawn: Sindh rabies programme](https://www.dawn.com/news/2003090) · [Tribune: 200,000+ bites, 35 deaths](https://tribune.com.pk/story/2632000/35-die-of-rabies-as-dog-bite-cases-cross-200000-1) · [Rabies burden estimate](https://link.springer.com/article/10.1007/s44197-025-00441-7)
- [Tribune: IHC bans culling and orders registries](https://tribune.com.pk/story/2609467/ihc-permanently-bans-poisoning-shooting-of-stray-dogs-in-islamabad) · [Punjab ABC policy enforced](https://en.dailypakistan.com.pk/30-May-2025/punjab-enforces-animal-birth-control-policy-after-court-bans-killing-of-stray-dogs) · [Lahore culling allegations](https://tribune.com.pk/story/2616817/lahore-municipal-body-faces-allegations-after-video-shows-dead-stray-dogs-near-ring-road) · [Dawn: Lahore numbers](https://www.dawn.com/news/2009314)
- [Rabies Free Karachi results](https://www.dawn.com/news/1801260) · [Gallup Pakistan culling poll](https://www.thenews.pk/print/1419993-majority-backs-culling-as-dog-bite-cases-hit-1m-annually-gallup) · [Woofy launch](https://propakistani.pk/2026/02/09/pakistans-first-animal-rescue-mobile-app-launched/) · [Brooke Pakistan](https://thebrooke.org/node/319) · [Donkey population](https://propakistani.pk/2026/06/11/pakistans-donkey-population-rises-by-200000-in-one-year/)
- [PTA: WhatsApp users](https://www.phoneworld.com.pk/social-media-usage-in-pakistan-pta-figures/) · [Broadband users](https://propakistani.pk/2026/11/02/pakistan-has-over-16-crore-broadband-internet-users/) · [HEC undergraduate policy](https://www.hec.gov.pk/english/policies/Pages/UGEP.aspx) · [Sahih al-Bukhari 2363](https://sunnah.com/bukhari:2363)

**Other countries**
- [India: Supreme Court modifies stray order](https://www.barandbench.com/news/supreme-court-modifies-stray-dogs-order-allows-release-from-shelters-after-vaccination-but-no-public-feeding) · [India ABC Rules 2023](https://pib.gov.in/PressReleasePage.aspx?PRID=1917510) · [Turkey stray law](https://hurriyetdailynews.com/turkish-parliament-passes-stray-animal-bill-199018) · [Bangladesh mass vaccination](https://www.who.int/news-room/feature-stories/detail/bangladesh-tackles-rabies-through-mass-dog-vaccination) · [Istanbul SemtPati](https://www.dailysabah.com/turkey/istanbul/new-app-to-make-life-easier-for-istanbuls-stray-animals)

**Volunteer psychology**
- [Citizen-science contribution patterns (PNAS 2015)](https://pmc.ncbi.nlm.nih.gov/articles/PMC4311847) · [FixMyStreet: responsiveness and repeat reporting](https://ora.ox.ac.uk/objects/uuid:2bd169fd-0b27-46e4-8b81-1ccfccf7c55a) · [iNaturalist user study](https://www.floridamuseum.ufl.edu/science/scientists-conduct-large-scale-study-of-inaturalist-users/)
- [Gamification meta-analysis](https://link.springer.com/article/10.1007/s10648-019-09498-w) · [Rewards and intrinsic motivation meta-analysis](https://pubmed.ncbi.nlm.nih.gov/10589297/) · [Leaderboards raise quantity, not quality](https://glassmanlab.seas.harvard.edu/annotated_works/mekler17.pdf) · [Absolute vs relative leaderboards](https://umtl.cs.uni-saarland.de/paper_preprints/Lessel-AbsoluteOrRelative.pdf)
- [Waze ranks](https://www.waze.com/discuss/t/your-rank-and-points/377943) · [iNaturalist research grade](https://help.inaturalist.org/support/solutions/articles/151000169936) · [iNaturalist location blurring](https://help.inaturalist.org/en/support/solutions/articles/151000233080-how-does-inaturalist-protect-the-locations-of-sensitive-species-) · [Compassion fatigue in shelter volunteers](https://faunalytics.org/compassion-fatigue-in-animal-shelter-volunteers/)

**Sustainability**
- [FixMyStreet Pro](https://www.societyworks.org/services/fixmystreet-pro/) · [SeeClickFix acquisition](https://www.govtech.com/biz/CivicPlus-Acquires-311-Software-Company-SeeClickFix.html) · [Dogs Trust Worldwide](https://dogstrust.org.uk/about-us/global) · [Pakistan data protection status](https://www.dlapiperdataprotection.com/?c=PK)

*Caveat: some figures come from news reports and search summaries rather than primary documents (noted where it matters). ICAM's own indicator tables were read through secondary guides. Company figures (Petco Love Lost, Duolingo) are self-reported.*
