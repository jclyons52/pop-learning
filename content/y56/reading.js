/* Pop Learning content pack — y56 / reading.
   Data only: shared/content.js loads this file on demand and merges the keys.
   Longer text with Latin suffixes, multi-clause sentences and inference. */
(function (global) {
  "use strict";
  var r = global.PopContentPacks || (global.PopContentPacks = {});
  r["y56/reading"] = {
    sightSets: [
      [
        ["environment", "We must look after the environment."],
        ["government", "The government built a new hospital."],
        ["necessary", "It is necessary to bring a hat."],
        ["definitely", "I will definitely come to the game."],
        ["separate", "Keep the wet clothes in a separate bag."],
        ["develop", "The team will develop a new plan."],
        ["equipment", "The equipment is stored in the shed."],
        ["experience", "She has experience with sailing."],
        ["immediately", "Come inside immediately, it is raining."],
        ["individual", "Each individual needs their own pencil."],
      ],
      [
        ["opportunity", "This is a good opportunity to learn."],
        ["particular", "I want that particular book."],
        ["probably", "It will probably rain this afternoon."],
        ["recognise", "Do you recognise this song?"],
        ["reference", "He used a dictionary as a reference."],
        ["relevant", "Only include the relevant facts."],
        ["shoulder", "She carried the bag on her shoulder."],
        ["stomach", "My stomach hurts after lunch."],
        ["temperature", "The temperature dropped last night."],
        ["vegetable", "Carrot is my favourite vegetable."],
      ],
    ],

    sentences: [
      "The expedition set off before the sun had risen over the hills.",
      "Although the path was steep, the group reached the summit by noon.",
      "Careful observation of the night sky reveals patterns across the seasons.",
      "She explained how the water cycle works, from the ocean to the clouds.",
      "The results of the experiment were surprising but the class recorded them anyway.",
      "He calculated the total cost and compared it with his savings.",
      "Volunteers cleaned the beach and counted the plastic bottles.",
      "The orchestra practised every Thursday before the concert.",
    ],

    stories: [
      {
        lines: [
          "The old telescope sat in the corner of the shed.",
          "Maya carried it outside and pointed it at the moon.",
          "At first she saw only a blur of white light.",
          "She turned the dial slowly until the edge grew sharp.",
          "Craters and grey plains appeared on the surface.",
          "She sketched what she saw and took it to school.",
        ],
        q: "What did Maya see once the edge grew sharp?",
        options: ["craters and plains", "a blur of light", "the shed"],
        answer: 0,
      },
      {
        lines: [
          "After the storm, the creek ran fast and brown.",
          "The bridge was under water, so the class took the long way.",
          "They climbed the hill and followed the fence line.",
          "At the top, they could see the whole valley shining.",
          "The teacher pointed out where the old road had been.",
          "Nobody complained about the extra walk.",
        ],
        q: "Why did the class take the long way?",
        options: ["the bridge was under water", "the hill was steep", "they were late"],
        answer: 0,
      },
      {
        lines: [
          "Every Saturday, Leo helps at his uncle's fruit stall.",
          "He stacks the apples in neat rows before the gates open.",
          "The busiest hour is just after nine.",
          "Leo counts the coins and writes the totals down.",
          "If a customer cannot decide, he offers a taste.",
          "By the end of the day, his legs are tired.",
        ],
        q: "What does Leo do when a customer cannot decide?",
        options: ["he offers a taste", "he counts the coins", "he closes the stall"],
        answer: 0,
      },
      {
        lines: [
          "The rain gauge on the fence records every storm.",
          "On Monday it filled to the second mark.",
          "By Thursday the water had reached the top.",
          "Dad tipped it out and wrote the number down.",
          "He compared the numbers with last winter.",
          "The garden will get more water next month.",
        ],
        q: "By Thursday, where had the water reached?",
        options: ["the top", "the second mark", "the fence"],
        answer: 0,
      },
      {
        lines: [
          "The last bus left the station at eleven.",
          "Ana sat by the window and watched the rain.",
          "Two stops later, an older woman climbed on.",
          "She had no change, so Ana paid her fare.",
          "They talked about the storm until the final stop.",
          "Ana walked home smiling.",
        ],
        q: "Why did Ana pay the fare?",
        options: ["the woman had no change", "the bus was late", "it was raining"],
        answer: 0,
      },
    ],
  };
})(window);
