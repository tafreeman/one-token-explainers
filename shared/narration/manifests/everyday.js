/* Auto-generated from shared/narration/scripts/everyday.json by tools/build-narration-manifests.mjs. */
(function (root) {
  'use strict';
  const manifest = {
  "version": 3,
  "track": "everyday",
  "token": "paris",
  "voice": {
    "profile": "everyday",
    "name": "Charon",
    "note": "Plain-language Everyday path; re-recordable in Audio Studio"
  },
  "totalDuration": 148.349,
  "clips": [
    {
      "id": "00-intro",
      "stop": 0,
      "title": "intro",
      "src": "shared/narration/audio/everyday/00-intro.mp3",
      "dur": 12.722,
      "cues": [
        {
          "t": 0,
          "s": "How AI writes one word."
        },
        {
          "t": 2.35,
          "s": "You're packing for Paris. Should you take an umbrella?"
        },
        {
          "t": 6.32,
          "s": "Follow that question from the moment you type it to the moment a reply appears."
        }
      ]
    },
    {
      "id": "01-pieces",
      "stop": 1,
      "title": "pieces",
      "src": "shared/narration/audio/everyday/01-pieces.mp3",
      "dur": 17.972,
      "cues": [
        {
          "t": 0,
          "s": "Take the words apart."
        },
        {
          "t": 1.653,
          "s": "An assistant reads with a box of puzzle pieces."
        },
        {
          "t": 5.027,
          "s": "A familiar word might fit on one piece. Another might take three. Even the little space before a word can travel with it."
        },
        {
          "t": 13.221,
          "s": "Pick a phrase. Could you put it back together if the borders disappeared?"
        }
      ]
    },
    {
      "id": "02-practice",
      "stop": 2,
      "title": "practice",
      "src": "shared/narration/audio/everyday/02-practice.mp3",
      "dur": 24.738,
      "cues": [
        {
          "t": 0,
          "s": "Get a feel for what fits."
        },
        {
          "t": 2.419,
          "s": "Finish this line in your head: I opened my umbrella in the..."
        },
        {
          "t": 7.132,
          "s": "Years of reading have given you a feel for the next word. An assistant gets practice by hiding the next piece of real text, guessing it, then seeing what the writer used."
        },
        {
          "t": 19.118,
          "s": "Every miss nudges its future guesses. Try the same unfinished line before and after practice."
        }
      ]
    },
    {
      "id": "03-clues",
      "stop": 3,
      "title": "clues",
      "src": "shared/narration/audio/everyday/03-clues.mp3",
      "dur": 37.721,
      "cues": [
        {
          "t": 0,
          "s": "Glance back for clues."
        },
        {
          "t": 1.639,
          "s": "You read Paris differently in a weather question than on a dinner menu. As the assistant reads a piece, it can give different amounts of attention to the pieces already on the page."
        },
        {
          "t": 13.336,
          "s": "Pick an underlined word. The ribbon shows its share of attention in a real reading by a small open model called Granite, just as it reached the first piece of Paris."
        },
        {
          "t": 24.35,
          "s": "This is its first layer, averaged over its attention heads. The word today still lies ahead, so it gets no share. Early layers lean on nearby pieces, so a bigger share doesn't mean a word matters more."
        }
      ]
    },
    {
      "id": "04-helpers",
      "stop": 4,
      "title": "helpers",
      "src": "shared/narration/audio/everyday/04-helpers.mp3",
      "dur": 31.869,
      "cues": [
        {
          "t": 0,
          "s": "Call a small team."
        },
        {
          "t": 1.691,
          "s": "A hospital can call the people a patient needs while everyone else carries on. Some assistants work a little like that. For each piece of writing, they hand part of the job to a few helpers."
        },
        {
          "t": 14.816,
          "s": "Pick a subject to call six helpers. These are pretend teams."
        },
        {
          "t": 18.973,
          "s": "Real helpers aren't sorted by topic like this: studies find they tend to specialize in kinds of pieces, such as punctuation, numbers or word endings, and a new six are chosen for every piece."
        }
      ]
    },
    {
      "id": "05-reply",
      "stop": 5,
      "title": "reply",
      "src": "shared/narration/audio/everyday/05-reply.mp3",
      "dur": 23.327,
      "cues": [
        {
          "t": 0,
          "s": "Write one more word."
        },
        {
          "t": 1.715,
          "s": "The assistant picks a piece, adds it to the reply and reads the longer line to pick again. Here each tap adds a whole word so you can watch the sentence grow."
        },
        {
          "t": 13.593,
          "s": "What if a perfectly good sentence gets the weather wrong? Give the assistant a weather report, then try the reply again. This practice report works offline."
        }
      ]
    }
  ]
};
  if (typeof module !== 'undefined' && module.exports) module.exports = manifest;
  if (root) (root.OneTokenNarration = root.OneTokenNarration || {})["everyday"] = manifest;
})(typeof window === 'undefined' ? null : window);
