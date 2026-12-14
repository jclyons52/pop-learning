/* Pop Learning content pack — found / reading.
   Data only: shared/content.js loads this file on demand and merges the keys.
   Sentences and story lines may only use the band's taught graphemes plus its
   sight words (content/manifest.json). */
(function (global) {
  "use strict";
  var r = global.PopContentPacks || (global.PopContentPacks = {});
  r["found/reading"] = {
    // Sight word sets (Australian "Magic Words" style): [word, sentence]
    sightSets: [
      [
        ["the", "Pat the dog."],
        ["I", "I can run."],
        ["a", "I see a cat."],
        ["to", "Go to bed."],
        ["and", "Mum and Dad."],
        ["is", "It is hot."],
        ["we", "We can play."],
        ["can", "I can jump."],
        ["see", "I can see you."],
        ["go", "Let's go now."],
        ["you", "I like you."],
        ["me", "Look at me."],
        ["my", "This is my hat."],
        ["up", "Look up high."],
        ["look", "Look at the dog."],
        ["it", "It is fun."],
        ["in", "Get in the car."],
        ["here", "Come here now."],
        ["play", "Let's play now."],
        ["like", "I like cake."],
      ],
      [
        ["he", "He is big."],
        ["was", "It was fun."],
        ["are", "We are happy."],
        ["for", "This is for you."],
        ["little", "A little mouse."],
        ["they", "They can run."],
        ["said", "Mum said yes."],
        ["come", "Come and play."],
        ["big", "A big red bus."],
        ["down", "Sit down here."],
        ["on", "Get on the bus."],
        ["mum", "I love Mum."],
        ["dad", "Dad is tall."],
        ["went", "We went home."],
        ["at", "Look at this."],
        ["no", "No, thank you."],
        ["yes", "Yes, please!"],
        ["cat", "The cat sat."],
        ["dog", "My dog can run."],
        ["am", "I am five."],
      ],
      [
        ["this", "This is my book."],
        ["us", "Come with us."],
        ["get", "Get the ball."],
        ["not", "I can not see."],
        ["too", "Me too!"],
        ["day", "It is a sunny day."],
        ["all", "We ate it all."],
        ["her", "Give it to her."],
        ["him", "Give it to him."],
        ["has", "She has a hat."],
        ["had", "I had fun."],
        ["out", "Go out to play."],
        ["will", "I will help."],
        ["one", "I see one frog."],
        ["two", "I have two hands."],
        ["three", "Three red hens."],
        ["red", "A red apple."],
        ["blue", "The blue sky."],
        ["run", "I can run fast."],
        ["jump", "Jump up high!"],
      ],
    ],

    // Decodable sentences (CVC + early sight words)
    sentences: [
      "The cat sat on the mat.",
      "A big dog can run.",
      "I can see a red fish.",
      "Mum has a hot bun.",
      "The sun is up.",
      "Dad and I run up the hill.",
      "Pat the pig in the pen.",
      "We go to the big bus.",
      "The fox is in the box.",
      "I like to play in the sun.",
    ],

    // Mini decodable stories with one comprehension question.
    // { lines:[...], q, options:[...], answer }
    stories: [
      {
        lines: ["Sam has a dog.", "The dog is big.", "The dog can run fast."],
        q: "What can the dog do?",
        options: ["run fast", "go to bed", "read a book"],
        answer: 0,
      },
      {
        lines: ["Pip is a cat.", "Pip sat on a mat.", "The mat is red."],
        q: "What colour is the mat?",
        options: ["red", "blue", "green"],
        answer: 0,
      },
      {
        lines: ["I see a fox.", "The fox is in a box.", "The box is big."],
        q: "Where is the fox?",
        options: ["in a box", "up a tree", "on the bus"],
        answer: 0,
      },
      {
        lines: ["Mum had a bun.", "The bun was hot.", "Mum gave it to me."],
        q: "Who got the bun?",
        options: ["me", "Dad", "the dog"],
        answer: 0,
      },
      {
        lines: ["We run to the bus.", "The bus is big and red.", "We get on the bus."],
        q: "What colour is the bus?",
        options: ["red", "yellow", "blue"],
        answer: 0,
      },
    ],
  };
})(window);
