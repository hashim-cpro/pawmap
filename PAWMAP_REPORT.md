# PawMap: Code Review and Feasibility Report

I cloned the repo and read all of it. It's about 1,100 lines of your own code across two commits from May 2026. Here's where it stands and whether the bigger idea can work.

## 1. Fix this first: the Appwrite admin key is public

The `.env` file was committed in the first commit. It contains your Appwrite project ID, a full Appwrite API key and the Flask secret. I cloned the repo without any GitHub login, so it looks public. Anyone can download that key and read, change or delete your whole Appwrite project. The test scripts also contain a test account's email and password.

1. In the Appwrite console, delete that API key and make a new one. Generate a new Flask secret too.
2. Remove `.env` from the repo and add it to `.gitignore`. It will stay in the git history, which is why step 1 matters more than this one.

I didn't use the key. My sandbox can't reach Appwrite anyway, so I couldn't run the app end to end.

## 2. What's been built so far

It's a working **lost-and-found pet prototype**, not yet the stray-animal tool you're describing.

- **Backend:** Flask in front of Appwrite. It handles register, login and logout, saves reports with photo or video uploads, and lists them.
- **Frontend:** a Leaflet map centred on Lahore with a "you are here" dot and place search. You drop 1 to 3 pins, fill a form, and the report appears as a coloured pin with a radius circle and a popup showing its photos.
- **Report form:** type is dog, cat or other. Incident is lost, found, sighting or injured. You can add a name, breed and media.

**Bugs and gaps I found:**

| Problem | Effect |
|---|---|
| The report list never sets a limit, and Appwrite returns 25 by default | Only the 25 newest reports ever show on the map |
| Uploads are saved to `/tmp/<filename>`, using the name the browser sends | A crafted filename could write files outside `/tmp` (security bug) |
| The database requires `animal_name`, but the form calls it optional | Reports without a name will probably fail |
| When you drop several pins they're averaged into one point, and the individual points aren't saved | The map has code to draw them, but there's never any data for it |
| The polygon and rectangle drawing tools are on the map but do nothing | Confusing for users |
| `map.js` and `requirements.txt` are saved in UTF-16 | Git treats `map.js` as a binary file, so its changes can't be reviewed; the "·" in popups shows as "�" |
| 2 of the 3 test files are scripts that log into the real Appwrite; 1 of the 4 offline tests fails | There's effectively no test suite |
| The READMEs point to `dbsetup.sql`, an old `pawmap/` folder and Windows paths that aren't in the repo; the setup script can't find `.env` from its new folder | Setup instructions are broken |
| No way to edit, close or moderate a report; Flask runs with `debug=True` | Not ready for real users |

The map, uploads and login are a reasonable starting point. The data model is the part that needs rethinking, because it's built around one lost pet rather than counting animals and logging incidents.

## 3. Is the idea possible?

**Yes. The technology is the easy part.** This has also been done before. Mission Rabies, a vaccination charity, built a phone app that records the GPS location of every dog vaccinated or seen. In Ranchi, India, teams used it to find wards below 70% vaccination coverage and go back to them. In Haiti, app-guided teams reached about 80% coverage against 44% with traditional methods. About 70% is the coverage generally needed to stop rabies spreading.

**The timing in Pakistan helps too:**
- The Lahore High Court stopped dog culling in Punjab in May 2025 (Eiraj Hassan vs Government of Punjab). Punjab then formally adopted its Animal Birth Control Policy (neuter and vaccinate instead of kill).
- In May 2026 the Islamabad High Court permanently banned shooting and poisoning stray dogs. It ordered a trap-sterilise-vaccinate-release approach and a **database of dog-bite incidents and vaccination records**.
- Enforcement lags. Culling has still been reported in Rawalpindi, and there's a contempt petition in Islamabad. Pakistan also has no central registry of dog bites or rabies deaths; estimates are about 1,000 deaths a year.

So the courts are asking local governments for exactly the data you want to collect, and those governments don't have it.

**The hard parts aren't technical:**
1. **Your map could be misused.** A public map of exactly where dogs live is also a guide for anyone who wants to cull or poison them. The public should only see rough neighbourhood-level heatmaps. Exact locations should go only to vetted vets, NGOs and officials.
2. **Reports aren't a headcount.** Ten volunteers might report the same dog. You can still get useful trends: reports per neighbourhood over time, the share of dogs with a vaccination mark, puppy sightings. Treat them as estimates, not a census.
3. **Keeping volunteers.** Most citizen-reporting apps die because users never see anything happen with their data. Each report should lead to something visible.
4. **Field conditions.** People will use cheap Android phones with patchy data. The app needs to work offline, be in Urdu, and take under 30 seconds per report.
5. **Safety and privacy.** Volunteers shouldn't approach aggressive animals. Bite reports involve medical information. Photos can carry the reporter's home GPS location in their metadata. People who report culling may need to stay anonymous.

## 4. Web app or mobile app?

**Start with an installable web app (a "PWA"), built on what you already have.** A web browser can already use the phone's camera and GPS. With some extra work it can save reports offline and send them when there's signal. It installs to the home screen, needs no Play Store approval, and the same code also gives you the desktop dashboard that NGOs and officials will use. Move to a native app later only if the offline mode proves too unreliable.

One option to consider: for organised field surveys with trained volunteers, free tools like **KoboToolbox** or **ODK** already do offline data collection very well. PawMap could then focus on what those tools don't do: the public map, dashboards and incident routing.

## 5. What the data could be used for

- **Planning neuter and vaccination campaigns.** Neighbourhood heatmaps show councils where to send their teams.
- **Measuring vaccination coverage.** Vaccinated dogs get a collar, paint mark or ear notch. Volunteers report marked versus unmarked dogs, and that gives a coverage estimate. This is the Mission Rabies method, and probably your strongest pitch to government.
- **Bites and rabies.** A bite map, plus a "what to do now" screen: wash the wound with soap and water for 15 minutes, then go to the nearest hospital that has anti-rabies vaccine.
- **Evidence of culling.** Time-stamped, located photos of culling, now that courts have banned it.
- **Getting help to injured animals.** Send injured or distressed reports straight to nearby rescuers and vets.
- **Donkeys, cattle and other animals.** Working-animal welfare cases, and stray cattle as a road danger.
- **Pets.** Owned-dog vaccination records, lost and found (what the current code does), and adoption. Owned dogs count towards the 70% too.
- **Feeders.** Register the local people who already feed strays as "community dog" caretakers. They're your most dedicated volunteers.
- **Research.** Anonymised data for vet schools such as UVAS Lahore, and for public-health researchers.

**How to bring the local government in:** they're legally required to do animal birth control now and have no data to plan with. Offer a free pilot in one neighbourhood or union council, then show them a heatmap and coverage numbers after a few weeks.

## 6. Suggested plan

1. **Now:** replace the API key and fix the bugs in the table above.
2. **Rebuild the data model** around two kinds of report:
   - **Animal sighting:** species (including donkey and cow), how many, condition, any vaccination mark, puppies.
   - **Incident:** bite, aggressive animal, distress, culling, dead animal.

   Add user roles so that what people can see depends on their access level. Also decide here whether to stay on Appwrite or move to Postgres with its PostGIS mapping extension (for example through Supabase), which makes neighbourhood heatmaps much easier.
3. **Turn it into a PWA:** offline saving, Urdu, a fast report form, and stripping location data from photos.
4. **Pilot** with 10 to 20 volunteers in one area for about a month, with a simple dashboard.
5. **Then** take it to the council and NGOs, and add pets, adoption and incident routing.

Open questions:
- Which city or area would you pilot in?
- Is this you and hashim-cpro (the repo owner) working together? It affects how changes get pushed.

## Sources

- [Tribune: Punjab bans stray dog killings, enforces ABC policy](https://tribune.com.pk/story/2548614/punjab-government-bans-stray-dog-killings-enforces-animal-birth-control-policy)
- [ProPakistani: LHC ruling ends dog culling in Punjab](https://propakistani.pk/2025/05/27/historic-lhc-ruling-finally-puts-an-end-to-dog-culling-in-punjab-for-good/)
- [ProPakistani: LHC ruling on culling in Rawalpindi](https://propakistani.pk/2025/02/17/lahore-high-court-issues-landmark-ruling-on-stray-dog-culling-in-rawalpindi/)
- [Tribune: IHC permanently bans poisoning and shooting of stray dogs](https://tribune.com.pk/story/2609467/ihc-permanently-bans-poisoning-shooting-of-stray-dogs-in-islamabad)
- [ProPakistani: IHC asked to act over culling ban violations](https://propakistani.pk/2026/09/10/islamabad-high-court-asked-to-act-over-stray-dog-culling-ban-violations/)
- [Dawn: Initiative to make Karachi rabies-free](https://www.dawn.com/news/1509000)
- [Dawn: Over 8,000 dog-bite cases at Karachi hospitals](https://www.dawn.com/news/1897539)
- [Tribune: Dog bite cases cross 200,000](https://tribune.com.pk/story/2632000/35-die-of-rabies-as-dog-bite-cases-cross-200000-1)
- [PMC: Pakistan rabies burden study](https://pmc.ncbi.nlm.nih.gov/articles/PMC12328853/)
- [PMC: Vaccinate-assess-move method in Ranchi, India](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC4696259/)
- [Univ. of Edinburgh: Smart vaccine scheme curbs rabies quickly](https://www.ed.ac.uk/news/2021/rabies-vaccine-scheme-to-curb-rabies-threat)
- [WVS data collection app](https://wvs.org.uk/data-collection-app)
