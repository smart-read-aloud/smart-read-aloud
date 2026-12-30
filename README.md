# Smart Read Aloud

A Chrome extension that reads web pages out loud. It reads tables like an actual human.

![Smart Read Aloud reading a page](picture.png)

## Install

1. Download [smart-read-aloud.zip](https://github.com/smart-read-aloud/smart-read-aloud/releases/latest/download/smart-read-aloud.zip) → unzip it in your Downloads folder

   It takes up 475 MB, mostly for Heart and Michael, the two best built-in voices. [Without them](https://github.com/smart-read-aloud/smart-read-aloud/releases/latest/download/smart-read-aloud-small.zip) it's 90 MB.
2. Go to `chrome://extensions` (type it in the address bar) → turn on **Developer mode** (top right)
3. Click **Load unpacked** (top left) → pick the smart-read-aloud folder in Downloads
4. Click the puzzle piece (right of the address bar) → click the pin next to Smart Read Aloud

Leave the smart-read-aloud folder in Downloads and Developer mode on, or it stops working.

## Update

It doesn't update on its own. To get the newest version:

1. Delete the smart-read-aloud folder and the smart-read-aloud zip from Downloads
2. Download [smart-read-aloud.zip](https://github.com/smart-read-aloud/smart-read-aloud/releases/latest/download/smart-read-aloud.zip) (or [the small one](https://github.com/smart-read-aloud/smart-read-aloud/releases/latest/download/smart-read-aloud-small.zip)) → unzip it in Downloads
3. Go to `chrome://extensions` → click the round arrow on Smart Read Aloud

## Use

Click the Smart Read Aloud icon (next to the puzzle piece) → click the paragraph where it should start.

## Voices

The built-in voices run on your computer (nothing gets sent anywhere). Heart and Michael need a graphics chip. Without one, Zoey and Preston read instead.

For Google's better voices, you need a Google API key (free in the US):

1. Go to [aistudio.google.com/apikey](https://aistudio.google.com/apikey) → sign in → **Create API key** → copy the key
2. Click the Smart Read Aloud icon → click the gear → paste the key under **Google key**

With Google's voices, the text it reads gets sent to Google.

## What doesn't work

Tables that are images, and languages other than English. I only use it on a Mac, but it also worked in a test on Windows and Linux (with Zoey and Preston).

Found a bug or have an idea? [Tell me here](https://github.com/smart-read-aloud/smart-read-aloud/issues).
