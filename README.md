# AI Video Forge

MR CLIPPER — AI VIDEO CREATION + AI CLIPPING PLATFORM

Upgrade the existing Mr Clipper application into a complete AI-powered video creation platform.

Mr Clipper must support TWO major workflows:

WORKFLOW 1 — CLIP EXISTING VIDEOS

YouTube/TikTok/other supported URL or uploaded video
→ AI analyzes content
→ Finds best moments
→ Creates multiple Shorts
→ Captions
→ Smart reframing
→ AI hooks
→ Titles
→ Hashtags
→ Export

WORKFLOW 2 — CREATE NEW VIDEOS WITH AI

User enters an idea/prompt
→ AI creates the script
→ AI creates scenes
→ AI generates/selects visuals
→ AI voiceover
→ AI captions
→ Background music
→ Transitions
→ Vertical video
→ Final video

The second workflow is a FIRST-CLASS feature and should be accessible directly from the dashboard.

1. MAIN DASHBOARD

Create two huge primary cards:

✂️ AI CLIPPER

Turn long videos into Shorts automatically.

Button:

Start Clipping

✨ AI VIDEO MAKER

Create complete videos from a simple idea.

Button:

Create With AI

Use the Mr Clipper yellow/black visual identity.

2. AI VIDEO MAKER

When the user clicks:

Create With AI

open a beautiful AI video creation workspace.

Title:

What do you want to create?

Large prompt box:

Describe your video...

Example placeholder:

"Create a 45-second motivational video about discipline, with cinematic visuals, powerful narration and dynamic captions."

Button:

✨ Generate Video

3. VIDEO CREATION MODES

Give users multiple creation modes.

TEXT TO VIDEO

User enters a prompt.

AI generates the complete video.

SCRIPT TO VIDEO

User provides a script.

AI converts it into scenes and creates the video.

IDEA TO VIDEO

User provides only an idea.

AI creates:

Script

Hook

Scenes

Voiceover

Visuals

Captions

Music

ARTICLE TO VIDEO

User pastes an article.

AI converts it into a short video.

BLOG TO VIDEO

Paste a blog/article URL where permitted.

AI extracts the content and creates a video.

IMAGE TO VIDEO

Upload an image.

AI animates it into video.

PRODUCT TO VIDEO

Upload product images/details.

AI creates a promotional video.

4. AI VIDEO CREATION WIZARD

Use a simple multi-step workflow.

STEP 1 — IDEA

User enters:

"What should the video be about?"

STEP 2 — PLATFORM

Choose:

TikTok

YouTube Shorts

Instagram Reels

Facebook Reels

YouTube

X

LinkedIn

STEP 3 — VIDEO FORMAT

Options:

9:16 Vertical

16:9 Landscape

1:1 Square

4:5

Default:

9:16

5. VIDEO LENGTH

Allow:

15 seconds

30 seconds

45 seconds

60 seconds

90 seconds

3 minutes

5 minutes

10 minutes

Custom

Also provide:

AI decides

AI selects duration based on the requested content.

6. VIDEO STYLE

Allow users to choose:

Cinematic

Viral Social

Documentary

Podcast

Educational

Motivational

News

Storytelling

Faceless

UGC

Corporate

Luxury

Gaming

Meme

Explainer

Product Advertisement

AI Avatar

Custom

7. AI SCRIPT GENERATOR

Before generating the video, AI creates:

HOOK

The first few seconds should immediately establish the topic.

SCRIPT

Complete narration.

SCENES

Break the script into visual scenes.

CTA

Generate an appropriate ending.

Display the script and allow the user to edit it.

Buttons:

Regenerate

Edit Script

Continue

8. AI SCENE GENERATOR

Automatically convert the script into scenes.

Example:

Scene 1
0:00–0:05

Visual:
Person walking alone through a city at night.

Narration:
"Most people give up before success begins."

Scene 2
0:05–0:11

Visual:
Close-up of someone working late at night.

Narration:
"But the difference isn't talent..."

Continue automatically.

Each scene should have:

Duration

Narration

Visual description

Transition

Camera movement

Text overlay

9. AI VISUAL GENERATION

Create an abstraction layer that can connect to multiple image/video generation providers.

Potential providers can include:

OpenAI image/video-capable services when available

Google Gemini/Veo services when available

Runway

Kling

Luma

Other compatible providers

Do not hard-code the platform to a single AI provider.

Create a provider abstraction:

VideoGenerationProvider

ImageGenerationProvider

This allows providers to be changed later.

10. AI STOCK FOOTAGE

If generated video is unnecessary or expensive, allow the AI to select relevant stock footage from licensed/authorized sources.

AI should decide:

GENERATE vs STOCK vs USER MEDIA

based on the scene.

Example:

A business video might use:

AI-generated visuals

Stock footage

User-uploaded logo

Product images

11. AI VOICEOVER

Add AI voice generation.

Allow users to select:

Voice

Male

Female

Neutral

Tone

Professional

Energetic

Calm

Deep

Emotional

Storytelling

News

Casual

Language

Support multiple languages where the selected voice provider supports them.

At minimum architect for:

English

French

Arabic

Spanish

German

Portuguese

Allow users to preview voices.

12. AI AVATAR MODE

Create optional AI avatar videos.

User chooses:

Avatar

Voice

Background

Language

Script

AI generates a presenter-style video.

Architecture should allow future integration with avatar providers.

13. AUTO CAPTIONS

Automatically generate captions from the final narration.

Caption styles:

Mr Clipper Bold

Viral

Clean

Cinematic

Minimal

Highlight

Karaoke

Allow:

Font

Size

Position

Animation

Word highlighting

Background

Color

Use yellow as the default highlight color.

14. AI DYNAMIC CAPTIONS

Important words should automatically be highlighted.

Example:

"Consistency is the SECRET to success."

The AI determines which words deserve emphasis.

Add subtle animation.

15. AI B-ROLL

Automatically generate or select B-roll.

The AI should analyze each sentence and determine the appropriate visual.

Example:

Narration:

"Artificial intelligence is changing the way businesses operate."

AI generates/selects:

AI technology visuals

Computer screens

Business environment

Futuristic imagery

16. AI CAMERA MOVEMENTS

For generated visuals, support:

Zoom in

Zoom out

Pan left

Pan right

Camera push

Camera pull

Cinematic movement

Static

Automatically choose movements where appropriate.

17. AI MUSIC

Generate or select appropriate background music.

Categories:

Cinematic

Motivational

Emotional

Energetic

Corporate

Dark

Suspense

Chill

Documentary

AI automatically adjusts music volume underneath narration.

Use properly licensed music sources or generated/authorized audio.

18. AI SOUND EFFECTS

Automatically add appropriate sound effects.

Examples:

Whoosh

Impact

Transition

Notification

Cinematic hit

Ambient sound

AI determines when effects improve the scene.

Allow:

Auto Sound Design

ON/OFF.

19. AI TRANSITIONS

Automatically select transitions based on the content.

Examples:

Cut

Fade

Zoom

Swipe

Blur

Flash

Match cut

Avoid excessive transitions.

20. AI HOOK GENERATOR

Generate multiple hooks.

Example:

Hook 1

"You are probably wasting hours every week without realizing it."

Hook 2

"Nobody tells you this about success."

Hook 3

"This one mistake is keeping you behind."

Allow:

Use Hook

or

Generate More

21. AI TITLE GENERATOR

Generate:

5–10 titles.

Include:

Curiosity titles

Educational titles

Emotional titles

Short titles

SEO-friendly titles

22. AI DESCRIPTION

Generate platform-specific descriptions.

For each platform:

TikTok description

YouTube description

Instagram caption

Facebook description

23. AI HASHTAGS

Generate relevant hashtags.

Separate:

Broad hashtags

Niche hashtags

Topic hashtags

Never promise that specific hashtags will make a video viral.

24. AI THUMBNAIL GENERATOR

Generate multiple thumbnail concepts.

Options:

AI-generated thumbnail

Extract frame

Custom image

Text-based design

Allow:

Generate 4

Then select the preferred thumbnail.

25. AUTO BRANDING

Apply the user's Brand Kit automatically.

Brand Kit contains:

Logo

Colors

Fonts

Watermark

Intro

Outro

Caption style

26. AI VIDEO EDITOR

After AI generation, open the final video in the editor.

Editor:

LEFT:

Script

Scenes

Media

Text

Captions

Music

Voice

Effects

Transitions

Brand

CENTER:

Video preview.

BOTTOM:

Timeline.

RIGHT:

Properties.

27. AI EDITOR COMMAND BAR

Add a powerful AI assistant inside the editor.

Command:

"Make this video more engaging."

AI can:

Improve pacing

Shorten scenes

Change captions

Add B-roll

Improve hook

Add zooms

Remove dead space

Change music

Command:

"Make this feel like a viral TikTok."

Command:

"Make this more professional."

Command:

"Make this cinematic."

Command:

"Make this 30 seconds."

Command:

"Translate this into French."

28. ONE-CLICK REPURPOSING

Add:

Repurpose

Take one video and automatically create:

TikTok version

YouTube Shorts version

Instagram Reels version

Facebook version

LinkedIn version

Each can have:

Different hook

Different captions

Different framing

Different title

Different description

29. AI CLIP + AI CREATION COMBINATION

This is a major Mr Clipper feature.

Allow the user to upload a long video and choose:

Clip It

Extract the best moments.

Create From It

Use the original video as source material and create a new edited video.

Both

Generate Shorts AND create new AI-enhanced videos.

30. AI FACeless VIDEO MODE

Create a dedicated:

FACeless VIDEO

workflow.

User enters:

Topic

AI creates:

Script

Narration

B-roll

AI visuals

Captions

Music

Sound effects

Transitions

Thumbnail

Example:

"Create a 60-second faceless video about the history of the Roman Empire."

Generate the entire video automatically.

31. CONTENT FACTORY

Create a powerful feature called:

AI CONTENT FACTORY

User enters:

Topic

Example:

"Personal finance"

Then chooses:

Generate 10 videos

Mr Clipper creates:

10 scripts

10 hooks

10 videos

10 titles

10 descriptions

10 hashtag sets

10 thumbnails

Put them into a production queue.

32. SERIES MODE

Allow users to create a recurring content series.

Example:

Series:

30 Days of Business Tips

AI generates:

Episode 1

Episode 2

Episode 3

...

Episode 30

Maintain consistent:

Voice

Visual style

Branding

Caption style

Intro/outro

33. CONTENT CALENDAR

Add:

Content Calendar

Users can organize generated videos by:

Date

Platform

Status

Campaign

Series

Statuses:

Draft

Generated

Edited

Ready

Published

34. AI CONTENT IDEAS

Add:

AI Ideas

AI suggests content based on:

User's niche

Previous videos

Existing projects

Trending topics where current data is available

User's chosen platforms

Generate:

10 ideas

50 ideas

100 ideas

35. AI TREND ASSISTANT

Create a future-ready trend system.

AI can identify potentially relevant current topics from authorized/current data sources.

Show:

Topic

Why it may matter

Suggested hook

Suggested video

Suggested title

Do NOT claim guaranteed virality.

36. AI TRANSLATION / DUBBING

Allow users to translate videos.

Example:

English → French

English → Arabic

French → English

etc.

AI can:

Translate script

Generate new voiceover

Generate translated captions

Preserve timing

Create new export

37. AUTO DUBBING

One original video can become:

English

French

Arabic

Spanish

German

etc.

Maintain the same visual structure.

38. VIDEO QUALITY ENHANCEMENT

Add optional AI enhancement:

Upscaling

Noise reduction

Voice enhancement

Background cleanup

Audio normalization

Color correction

Only use capabilities actually supported by the connected processing provider.

39. AI VOICE CLEANUP

For uploaded videos:

Detect and improve:

Background noise

Echo

Volume inconsistencies

Speech clarity

Allow:

Enhance Voice

40. AI SILENCE EDITING

Automatically remove:

Long pauses

Dead air

Filler words where appropriate

Preserve natural speech.

41. MULTI-SPEAKER DETECTION

For podcasts/interviews:

Automatically detect speakers.

Example:

Speaker 1

Speaker 2

Speaker 3

AI can automatically create layouts such as:

Single speaker

Two-person split screen

Speaker focus

Dynamic speaker switching

42. SMART PODCAST MODE

When the uploaded video is a podcast:

AI automatically:

Detects speakers.

Transcribes conversation.

Finds strongest moments.

Creates Shorts.

Tracks speakers.

Adds captions.

Adds dynamic zoom.

Generates hooks.

Generates titles.

Generates descriptions.

43. AI QUALITY CHECK

Before export:

Run:

AI Quality Check

Check:

Captions

Audio

Video

Aspect ratio

Safe zones

Scene continuity

Missing media

Rendering errors

Display:

Ready to Export ✓

44. FINAL GENERATION SCREEN

After generation:

Your Video Is Ready 🎉

Show:

Large video preview.

Information:

Duration

Resolution

Aspect ratio

Voice

Caption style

Music

AI score

Buttons:

Edit

Regenerate

Download

Create Another

45. AI COST CONTROL

This is extremely important for the business.

Do not automatically generate expensive AI video assets multiple times.

Use:

Preview generation

Low-resolution drafts

Cached assets

Reusable scenes

Provider selection

Generation limits

Job queues

Only generate final high-quality assets after the user approves the concept.

46. PROVIDER FALLBACK SYSTEM

Create:

AI Provider Manager.

If Provider A fails:

Try Provider B.

If Provider B is unavailable:

Use Provider C.

Admin can configure priority:

Provider A

Provider B

Provider C

This prevents the entire application from depending on one AI provider.

47. JOB QUEUE

All expensive operations should use background jobs.

Examples:

VIDEO_ANALYSIS

TRANSCRIPTION

CLIP_GENERATION

SCRIPT_GENERATION

IMAGE_GENERATION

VIDEO_GENERATION

VOICE_GENERATION

CAPTION_GENERATION

RENDER

EXPORT

Show real-time status.

48. CREDIT SYSTEM

Track separate usage:

AI Video Generation

AI Image Generation

Voice Generation

Video Processing

Transcription

Rendering

Storage

Make costs configurable from Admin.

49. ADMIN AI CONTROL CENTER

Admin can configure:

AI providers

API keys

Model selection

Priority

Credit cost

Maximum duration

Maximum resolution

Queue limits

Fallback providers

50. MR CLIPPER PRODUCT POSITIONING

The application should NOT be positioned simply as:

"AI video cutter."

Position it as:

MR CLIPPER

AI Video Creation & Repurposing Platform

Main promise:

Create. Clip. Repurpose. Publish.

The complete workflow:

IDEA → AI VIDEO → CLIPS → EDIT → CAPTIONS → REPURPOSE → EXPORT

51. FINAL PRODUCT STRUCTURE

Main navigation:

Dashboard

AI Video Maker

AI Clipper

AI Content Factory

Projects

Templates

Brand Kit

Content Calendar

Analytics

Billing

Settings

52. THE MOST IMPORTANT EXPERIENCE

The user should be able to open Mr Clipper and choose:

✨ CREATE A VIDEO

"I have an idea."

OR

✂️ CLIP A VIDEO

"I already have a video."

OR

🚀 CONTENT FACTORY

"I want many videos."

These three actions should form the core of the entire product.

Build the platform around these three experiences rather than making the user navigate through complicated menus.

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/b61d4016-3317-44f2-8f74-d4259883dd17).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
