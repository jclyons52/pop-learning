/* Pop Learning content pack — y56 / reading.
   Data only: shared/content.js loads this file on demand and merges the keys.
   Longer text with Latin suffixes, multi-clause sentences and inference.

   `passages` are the Story Pop comprehension texts for Year 5-6 readers, in the
   same shape as the y34 pack: multi-paragraph text, four typed questions, each
   answer carrying `sentence`, the line from the passage that proves it. */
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

    passages: [
      {
        slug: "the-flood-line",
        year: 5,
        genre: "narrative",
        title: "The Flood Line",
        text: [
          "The flood mark is a thin brown line on the brick wall of the hall, about a metre above my head. Nan says the water sat there for four days in 1974, and that people rowed bread across to the school. Every kid in town has stood under that line and tried to imagine it.",
          "When the rain started on Friday, nobody panicked. The creek is wide and slow and the paddocks were already full, so the water had somewhere to go. By Saturday afternoon it had gone somewhere else. Dad moved the ute up to the hill and we carried the chooks there in crates, two at a time, with the water running over our boots.",
          "The power went out at eight. We ate cold sausages and listened to the radio, and Nan told us again about the bread, and about her mother's piano that floated out of the front door and turned in the current like something alive. I had heard the story so many times that I could see the piano.",
          "In the morning the water was still over the road, but it had stopped climbing. Dad walked down to the corner and came back with the news that it had peaked forty centimetres below the brown line. Nobody cheered. We stood in the yard and looked at the top of it, and I understood for the first time why the line is painted there and never sanded off.",
        ],
        gloss: [
          ["peaked", "reached its highest point"],
          ["current", "the flow of water moving in one direction"],
        ],
        questions: [
          {
            type: "literal",
            q: "How high did the water peak compared with the old mark?",
            options: [
              "forty centimetres below it",
              "a metre above it",
              "exactly on the line",
              "two metres below it",
            ],
            answer: 0,
            because: "Dad comes back with the measurement after the water stops climbing.",
            sentence:
              "Dad walked down to the corner and came back with the news that it had peaked forty centimetres below the brown line.",
          },
          {
            type: "literal",
            q: "What did the family carry up to the hill in crates?",
            options: ["the chooks", "the piano", "cold sausages", "the radio"],
            answer: 0,
            because: "The second paragraph describes carrying the chooks two at a time.",
            sentence:
              "Dad moved the ute up to the hill and we carried the chooks there in crates, two at a time, with the water running over our boots.",
          },
          {
            type: "inference",
            q: "Why does the town keep the brown line on the wall?",
            options: [
              "It records how high the water has come before",
              "It shows where the brickwork is damaged",
              "It marks the height of the hall door",
              "It was painted by the children at school",
            ],
            answer: 0,
            because: "The narrator works out the line's purpose only after seeing real water.",
            sentence: "I understood for the first time why the line is painted there and never sanded off.",
          },
          {
            type: "mainIdea",
            q: "What is the main idea of this passage?",
            options: [
              "A flood mark means more once you have watched water rise",
              "Floods in small towns are always worse than in cities",
              "Families should keep their animals on a hill",
              "The 1974 flood was the worst in the town's history",
            ],
            answer: 0,
            because: "The story moves from a line the narrator imagines to a night that makes it real.",
            sentence: "Every kid in town has stood under that line and tried to imagine it.",
          },
        ],
      },
      {
        slug: "the-hollow-that-keeps-the-bush-alive",
        year: 5,
        genre: "information",
        title: "The Hollow That Keeps the Bush Alive",
        text: [
          "An old eucalypt with a hole in it is worth more to the bush than a young one with a straight trunk. The hole is a hollow, and it takes a long time to make. Most eucalypts need at least eighty years before a branch scar rots out far enough to give an animal somewhere to live.",
          "Hollows are not evenly spread. A tree has to lose a limb and then survive long enough for fungi and insects to soften the wood inside. Fire can hurry the process, but too much fire destroys it. Only a few trees on a property ever grow the right hollow in the right place.",
          "What lives in them reads like a list of the bush at night. Brushtail possums curl up in them, sugar gliders sleep in groups, and powerful owls need hollows so large that a single tree might be the only one for kilometres. Microbats crowd in by the dozen. Some ducks nest five metres off the ground in a hollow wide enough to sit in.",
          "A hollow you can see from the road is often the only home on that property for a family of owls. This is why a dead tree is often left standing, and why it can be against the law to remove one without a check. A tree with a hollow cannot be replaced by planting a seedling. You can plant a tree; you cannot plant eighty years.",
        ],
        gloss: [
          ["hollow", "an empty space inside a tree that an animal can live in"],
          ["limb", "a large branch of a tree"],
        ],
        questions: [
          {
            type: "literal",
            q: "How long does a eucalypt usually need before it has a hollow?",
            options: [
              "at least eighty years",
              "at least eight years",
              "about twenty years",
              "a hundred and fifty years",
            ],
            answer: 0,
            because: "The first paragraph gives the usual time before a hollow is usable.",
            sentence:
              "Most eucalypts need at least eighty years before a branch scar rots out far enough to give an animal somewhere to live.",
          },
          {
            type: "literal",
            q: "Which animal in the passage needs an unusually large hollow?",
            options: ["the powerful owl", "the sugar glider", "the microbats", "the brushtail possum"],
            answer: 0,
            because: "The third paragraph singles out the powerful owl's need for size.",
            sentence:
              "powerful owls need hollows so large that a single tree might be the only one for kilometres",
          },
          {
            type: "inference",
            q: "Why is a hollow tree hard to replace once it is removed?",
            options: [
              "A planted seedling needs many decades to grow a hollow",
              "Seedlings are expensive to buy",
              "Only owls can make a hollow",
              "Ducks will not nest in a new tree",
            ],
            answer: 0,
            because: "The last line contrasts planting a tree with the time a hollow takes.",
            sentence: "You can plant a tree; you cannot plant eighty years.",
          },
          {
            type: "mainIdea",
            q: "What is the main idea of this text?",
            options: [
              "Hollows are scarce and slow to form, so old trees are worth keeping",
              "Eucalypts are the most common tree in Australia",
              "Possums and owls are becoming rare",
              "Dead trees should always be cleared",
            ],
            answer: 0,
            because: "The text explains how slow hollows are and why removing one cannot be undone.",
            sentence: "A tree with a hollow cannot be replaced by planting a seedling.",
          },
        ],
      },
      {
        slug: "let-the-creek-flow",
        year: 5,
        genre: "persuasive",
        title: "Let the Creek Flow",
        text: [
          "The channel that carries Merri Creek through our suburb was straightened and lined with concrete in the 1960s. Photos in the library show a wide drain, bare and dry. The plan now in front of the council would pull up sixty metres of that concrete and let the creek run between rocks and native grasses again.",
          "Some ratepayers will say the concrete has worked for sixty years. They are right that it does not flood, but that is partly because it does not hold anything. A straight drain carries water away fast and takes everything with it: the soil, the seeds, the insects. Nothing lives in it except algae, and algae is not a habitat.",
          "A natural channel works differently. Rocks slow the water, grasses hold the banks, and frogs come back within two summers. Slower water also runs clearer, which is the cheapest water quality work a council can buy. On hot days a creek with shade is several degrees cooler than a footpath.",
          "The cost is real: sixty metres of rock work is not free. But the council already budgets for repairs on the concrete each year, and the concrete is cracking. The question is not whether we spend money on this channel. It is whether the money builds a drain or a creek.",
        ],
        gloss: [
          ["channel", "the path a creek runs through"],
          ["habitat", "the place where a plant or animal lives"],
        ],
        questions: [
          {
            type: "literal",
            q: "How much concrete would the plan pull up?",
            options: ["sixty metres", "six metres", "sixteen metres", "six hundred metres"],
            answer: 0,
            because: "The first paragraph gives the length of concrete involved.",
            sentence:
              "The plan now in front of the council would pull up sixty metres of that concrete and let the creek run between rocks and native grasses again.",
          },
          {
            type: "literal",
            q: "What does the writer say lives in the concrete channel now?",
            options: ["algae", "frogs", "native grasses", "insects"],
            answer: 0,
            because: "The second paragraph says nothing else lives in the drain.",
            sentence: "Nothing lives in it except algae, and algae is not a habitat.",
          },
          {
            type: "inference",
            q: "Why does the writer point out the cracking concrete and the repair budget?",
            options: [
              "To show money is already being spent that a natural channel would replace",
              "To prove that concrete is stronger than people think",
              "To explain who is allowed to fix the drain",
              "To suggest the creek should be fully covered",
            ],
            answer: 0,
            because: "The repair spending makes the cost of doing nothing part of the argument.",
            sentence:
              "But the council already budgets for repairs on the concrete each year, and the concrete is cracking.",
          },
          {
            type: "mainIdea",
            q: "What is the writer's purpose?",
            options: [
              "To argue the council should return the creek to a natural channel",
              "To describe the history of the suburb's streets",
              "To warn residents about flooding",
              "To report what frogs do in summer",
            ],
            answer: 0,
            because: "The final two lines frame the choice as drain or creek.",
            sentence: "It is whether the money builds a drain or a creek.",
          },
        ],
      },
      {
        slug: "why-a-bushfire-sky-turns-orange",
        year: 6,
        genre: "information",
        title: "Why a Bushfire Sky Turns Orange",
        text: [
          "Sunlight looks white, but it is a mixture of every colour. When light passes through air it meets molecules and particles that bounce it in all directions. This bouncing is called scattering, and different colours scatter differently.",
          "Short wavelengths scatter far more than long ones. Blue light, at the short end, is scattered so strongly that it lights up the whole sky, which is why the sky looks blue at midday. Red light, at the long end, keeps travelling mostly in a straight line. This is also why the sky near the horizon looks paler than the sky overhead, since light arriving from there has passed through far more air.",
          "Smoke changes the size of the particles doing the scattering. A bushfire sends up particles much larger than air molecules. Large particles scatter every colour about equally, so thick smoke turns the sun into a pale disc and the sky into a flat grey or brown.",
          "The orange sky comes from smoke that has thinned. With fewer, finer particles, the short blue wavelengths are scattered out of the direct line of sight while the long red and orange wavelengths come through. The sun can then look like a red coin above the ridge, and the light on the ground turns the paddocks the colour of a rusty tin, even at midday.",
        ],
        gloss: [
          ["scattering", "bouncing light in many different directions"],
          ["wavelengths", "the lengths of light waves, which decide their colour"],
        ],
        questions: [
          {
            type: "literal",
            q: "Which colour of light keeps travelling mostly in a straight line?",
            options: ["red light", "blue light", "white light", "every colour equally"],
            answer: 0,
            because: "The second paragraph contrasts red with strongly scattered blue.",
            sentence: "Red light, at the long end, keeps travelling mostly in a straight line.",
          },
          {
            type: "literal",
            q: "How big are the particles a bushfire sends up, compared with air molecules?",
            options: ["much larger", "much smaller", "exactly the same size", "too small to measure"],
            answer: 0,
            because: "The third paragraph compares fire particles with air molecules.",
            sentence: "A bushfire sends up particles much larger than air molecules.",
          },
          {
            type: "inference",
            q: "Why does thick smoke make the sky grey rather than orange?",
            options: [
              "Every colour scatters about equally, so the light stays an even mix and looks grey",
              "There is no sunlight at all through thick smoke",
              "Grey particles block the sun completely",
              "The smoke reflects the ground's colour",
            ],
            answer: 0,
            because: "If all colours scatter equally, nothing is separated out to colour the sky.",
            sentence:
              "Large particles scatter every colour about equally, so thick smoke turns the sun into a pale disc and the sky into a flat grey or brown.",
          },
          {
            type: "mainIdea",
            q: "What is the main idea of this text?",
            options: [
              "The colour of a smoky sky depends on the size of the particles scattering light",
              "Bushfires are more dangerous at midday than at night",
              "Blue light is the brightest colour in sunlight",
              "Smoke always makes the sun look red",
            ],
            answer: 0,
            because: "The text builds one explanation: particle size decides what colour reaches your eye.",
            sentence: "Smoke changes the size of the particles doing the scattering.",
          },
        ],
      },
    ],
  };
})(window);
