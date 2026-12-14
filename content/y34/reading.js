/* Pop Learning content pack — y34 / reading.
   Data only: shared/content.js loads this file on demand and merges the keys.
   Comprehension text with suffixes, silent letters and multi-clause sentences. */
(function (global) {
  "use strict";
  var r = global.PopContentPacks || (global.PopContentPacks = {});
  r["y34/reading"] = {
    sightSets: [
      [
        ["different", "Every shell is different."],
        ["important", "It is important to listen."],
        ["decide", "We must decide which way to go."],
        ["describe", "Can you describe what you saw?"],
        ["certain", "I am certain it was a fox."],
        ["business", "The shop is a small business."],
        ["minute", "Wait a minute for me."],
        ["interest", "She has an interest in space."],
        ["believe", "I believe your story."],
        ["favourite", "Blue is my favourite colour."],
      ],
      [
        ["question", "I have a question about the moon."],
        ["remember", "Remember to pack your bag."],
        ["breathe", "Breathe in slowly and count to four."],
        ["measure", "We measure the string with a ruler."],
        ["pressure", "The pressure of the water is strong."],
        ["although", "Although it was cold, we went out."],
        ["therefore", "It rained, therefore the game stopped."],
        ["woman", "The woman is reading a book."],
        ["women", "Three women are running the race."],
        ["children", "The children are playing outside."],
      ],
    ],

    sentences: [
      "The children carried their lunches to the shady tree.",
      "Although the wind was strong, the small boat stayed upright.",
      "We measured the garden bed before we planted the seeds.",
      "She described the strange creature she saw in the forest.",
      "The teacher asked a question about the story we had read.",
      "It was difficult to decide which book to take home.",
      "The storm came quickly and the lights went out.",
      "He remembered to feed the chickens before breakfast.",
    ],

    stories: [
      {
        lines: [
          "Nina found a small tortoise near the fence.",
          "It had a crack in its shell and could not move quickly.",
          "She carried it to the garden and gave it water.",
          "For three days it stayed under the fern.",
          "On the fourth day, the tortoise walked away.",
        ],
        q: "Where did Nina find the tortoise?",
        options: ["near the fence", "in the pond", "on the road"],
        answer: 0,
      },
      {
        lines: [
          "The school garden was full of weeds.",
          "The class decided to clear it on Friday.",
          "They pulled and dug until their hands were sore.",
          "By lunchtime, the patch was dark and clean.",
          "Next week they will plant beans and corn.",
        ],
        q: "When did the class clear the garden?",
        options: ["on Friday", "on Monday", "at lunchtime"],
        answer: 0,
      },
      {
        lines: [
          "A storm rattled the windows all night.",
          "In the morning, the yard was covered in leaves and sticks.",
          "Dad and I found a bird's nest on the path.",
          "We placed it back in the tall tree.",
          "The mother bird returned before dark.",
        ],
        q: "What did Dad and I find on the path?",
        options: ["a bird's nest", "a stick", "a window"],
        answer: 0,
      },
      {
        lines: [
          "Jon wanted to build a kite.",
          "He measured the paper and cut it into a diamond.",
          "He taped the straws on for the frame.",
          "His sister tied the long string to the middle.",
          "They took the kite to the beach and it flew.",
        ],
        q: "What shape was the paper cut into?",
        options: ["a diamond", "a circle", "a square"],
        answer: 0,
      },
      {
        lines: [
          "Every night the lighthouse lamp turned slowly.",
          "The keeper climbed the stairs to check the light.",
          "Ships far out at sea could see the bright beam.",
          "When the light failed, he lit the old spare lamp.",
          "The boats stayed safe until morning.",
        ],
        q: "What did the keeper check each night?",
        options: ["the light", "the stairs", "the boats"],
        answer: 0,
      },
    ],
  };
})(window);
