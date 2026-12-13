# PawMap Instagram kit

All images are in [export/](export/). The editable source pages are the `.html` files next to this one. Open any of them in a browser to see every frame side by side.

> **Handle:** every asset says **@pawmap**. If that handle isn't available, replace `@pawmap` in the four HTML files and re-export (see "Editing and re-exporting" at the bottom).

---

## 1. Profile setup

| Field | What to put |
|---|---|
| **Profile picture** | `export/profile-01.png` (teal). Use `profile-02.png` (sunset) during campaigns. |
| **Name** (searchable) | `PawMap · Street Animal Map` |
| **Category** | Nonprofit Organization (or Community) |
| **Bio** (≤150 characters) | see below |
| **Link** | The pilot sign-up form or a link page. Add the website once it's live. |

**Bio, option A (recommended; global, no flag):**
```
The map for street animals 🐾
Spot one → report it → see the help it gets
Rabies-free streets by 2030
Join the pilot 👇
```

**Bio, option B (names the pilot country):**
```
Safer streets for kids & dogs 🐾
Report street animals in 15 sec
Piloting in Pakistan, built for the world 🌍
Join us 👇
```
Both are under Instagram's 150-character limit.

---

## 2. Story highlights

Upload each cover as a story, add it to a highlight, then choose it as the highlight's cover.

| File | Highlight name | What to keep in it |
|---|---|---|
| `highlight-01.png` (paw) | **About** | What PawMap is; the carousel slides |
| `highlight-02.png` (pin) | **Report** | How to make a report, step by step |
| `highlight-03.png` (alert) | **Bitten?** | `story-bitten-what-to-do.png` plus local rabies vaccine centres |
| `highlight-04.png` (heart) | **Volunteer** | Spotter, Guardian and Surveyor roles; how to join |
| `highlight-05.png` (people) | **Partners** | NGOs, vets, universities and councils on board |
| `highlight-06.png` (star) | **Wins** | Rescue updates and "70% club" celebrations |

---

## 3. Launch post: the 10-slide carousel

**Files:** `export/carousel-01.png` … `carousel-10.png`, in order. They're 1080×1350 (4:5, the tallest size the feed allows).

**Caption:**
```
285,000 dog bites in Sindh last year. Around 1,000 people die of rabies in Pakistan every year, and every one of those deaths is preventable. 🐾

Culling has never fixed it: new dogs just move into the empty streets. The courts have now banned it. What actually works is vaccinating 70% of the dogs in every neighbourhood.

The problem? No city knows its number.

That's why we're building PawMap:
📍 Report a street animal in 15 seconds
🤝 Neighbours confirm, rescuers & vets act
📸 You see exactly what happened, every time
📊 Your area's vaccination meter climbs toward 70%

We never show exact dog locations publicly, and feeders and reporters stay anonymous.

We're starting a pilot and looking for Spotters, Guardians and Surveyors. Follow along, and send this to your neighbourhood WhatsApp group 💬

Sources: Pakistan Medical Association (via Dawn, 2026), WHO, Lahore & Islamabad High Court rulings (2025–26).
```

**Roman Urdu version (first comment, or a second post):**
```
Sirf Sindh mein pichle saal 2,85,000 dog bites. Rabies se har saal ~1,000 log mar jaate hain, aur har maut roki ja sakti hai. 🐾

Kuttay maarna kabhi hal nahi bana, aur ab adalat ne isay ban kar diya hai. Asal hal: har mohallay ke 70% kuttay vaccinated hon.

PawMap ke saath:
📍 15 second mein report karein
🤝 Rescuers aur vets madad karte hain
📸 Aap ko pata chalta hai ke kya hua

Apne mohallay ke WhatsApp group mein share karein 💬
```
*(Have a native speaker check this before posting.)*

**Hashtags** (put 5 to 8 in the first comment, not more):
```
#PawMap #RabiesFreePakistan #ZeroBy30 #StreetDogs #AnimalWelfarePakistan #OneHealth #Lahore #Karachi #Islamabad
```

**Alt text** (Advanced settings → Accessibility, one per slide):
1. PawMap logo. Headline: "Safer streets for kids and dogs." Pakistan has a street-dog crisis; this is what fixes it.
2. 285,000 dog bites in Sindh in 2025. About 1,000 people die of rabies in Pakistan each year; worldwide, 4 in 10 victims are children.
3. Killing dogs doesn't work, and it's now illegal. Court rulings in Lahore in 2025 and Islamabad in 2026; cities must vaccinate and neuter instead.
4. The magic number is 70%. Vaccinate 70% of dogs in an area and rabies stops spreading. No city in Pakistan knows its number.
5. Meet PawMap: report a street animal in 15 seconds. A phone shows a short report form.
6. How it works: you spot it, neighbours confirm, rescuers and vets act, you see what happened.
7. A neighbourhood vaccination meter at 61%, aiming for 70%.
8. Built for residents, rescuers and NGOs, and cities.
9. Our promise: exact dog locations are never public, feeders and reporters stay anonymous, and only vetted rescuers see where to go.
10. Join the pilot as a Spotter, Guardian or Surveyor. Follow @pawmap.

---

## 4. The first nine posts (a full grid)

Instagram profiles show posts in rows of three, so plan in threes. Use the templates in `post-templates.html` and `stories.html`.

| # | Post | Template |
|---|---|---|
| 1 | **Launch carousel** (this kit) | carousel |
| 2 | "Did you know? An ear-notch means vaccinated and neutered" | `template-02.png` |
| 3 | "Bitten by a dog? 3 steps" (save-worthy, also as a story) | `story-bitten-what-to-do.png`, adapted to 4:5 |
| 4 | Meet a partner NGO (photo plus quote) | `template-01.png` layout |
| 5 | "What is a Guardian?" (feeders and caretakers) | carousel style, 3–4 slides |
| 6 | First rescue update from the pilot | `template-01.png` before/after |
| 7 | "Why culling fails" myth-buster | `template-02.png` |
| 8 | Volunteer spotlight (with consent) | `template-01.png` |
| 9 | Pilot month-1 numbers | `template-03.png` |

**How often:** 2 posts a week, plus stories whenever there's a rescue update. Run campaigns around World Rabies Day (28 September) and the start of university semesters.

---

## 5. Brand rules for anyone making posts

- **Colours:** sticker teal `#05616E`, bubblegum `#FF83D1`, sunbeam `#FDCD7B`, cream `#FFF8EF`, ink `#0B2E33`. Pink and yellow are background colours; put ink-coloured text on them, never white.
- **Fonts:** Fredoka (headlines), Nunito (body text), Caveat (handwritten notes, used sparingly). Fredoka and Nunito are free on Google Fonts; Caveat is in `frontend/assets/`.
- **Signature elements:** the thick teal sticker outline with a solid drop shadow (never a soft, blurred shadow), the five-step sunset bands, headline letters that hop, and one-pen doodles.
- **Every slide gets** the logo at the top, the sunset strip and `@pawmap` at the bottom, and a page counter on carousels.
- **Photos:** never show an exact location (no street signs or house numbers), blur faces and number plates, and keep graphic injury photos off the feed (they're fine in stories, with a warning).
- **Tone:** hopeful and practical. Talk about safety and solutions, not guilt. Speak to people who fear dogs as well as people who love them.

---

## 6. Editing and re-exporting

```bash
# after editing an HTML file (or the icon sprites)
python3 brand/inline_icons.py brand/instagram/stories.html brand/instagram/post-templates.html
brand/render.sh brand/instagram/carousel.html 10 1080 1350 brand/instagram/export carousel
brand/render.sh brand/instagram/profile.html 2 1080 1080 brand/instagram/export profile
brand/render.sh brand/instagram/stories.html 9 1080 1920 brand/instagram/export story
brand/render.sh brand/instagram/post-templates.html 3 1080 1350 brand/instagram/export template
```
Requires Google Chrome. Fonts load from Google Fonts, so stay online while exporting. The stories export saves files as `story-01…09`. Covers 1–6 are the highlights; 7–9 are rescue update, bitten, and area-70.
