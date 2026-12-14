/* Pop Learning content pack — y34 / reading.
   Data only: shared/content.js loads this file on demand and merges the keys.
   Comprehension text with suffixes, silent letters and multi-clause sentences.

   `passages` are the Story Pop comprehension texts for competent Year 3-4
   readers: a multi-paragraph passage and four typed questions. Each question
   carries `sentence`, the line from the passage that proves the answer, so a
   question can never drift away from its text (scripts/packs.ts checks it is
   quoted verbatim). `gloss` is two tricky words per text, tapped to hear. */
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

    passages: [
      {
        slug: "the-swooping-magpie",
        year: 3,
        genre: "narrative",
        title: "The Swooping Magpie",
        text: [
          "Every spring, the magpie in our street started to swoop. Dad said it was not being nasty. The bird had a nest in the gum tree and wanted to keep it safe. The magpie only chased people who walked too close to the tree.",
          "On Monday, Riley rode home from school along the back lane. The magpie came down fast and clicked its beak near his helmet. Riley pedalled so hard that his lunchbox bounced out of the basket. When he reached our gate, he was laughing and shaking at the same time.",
          "That afternoon, Dad cut a strip of cardboard into a helmet shape and taped it over the top of Riley's head. He said it was not a real helmet, and that it would only make the bird think twice. The next morning, the cardboard bounced and the magpie stayed in the tree. We still walked past quietly, because the bird had babies up there and it only wanted them to be safe.",
        ],
        gloss: [
          ["swoop", "dive down quickly at someone or something"],
          ["pedalled", "pushed the pedals of a bike around"],
        ],
        questions: [
          {
            type: "literal",
            q: "Why did the magpie swoop at people?",
            options: [
              "It had a nest in the gum tree",
              "It wanted the children's lunches",
              "It was looking for a new tree",
              "It was being nasty for fun",
            ],
            answer: 0,
            because: "The passage says the bird had a nest and wanted to keep it safe.",
            sentence: "The bird had a nest in the gum tree and wanted to keep it safe.",
          },
          {
            type: "literal",
            q: "What fell out of the bike basket?",
            options: ["a lunchbox", "a helmet", "a cap", "a school bag"],
            answer: 0,
            because: "Riley pedalled so hard that his lunchbox bounced out of the basket.",
            sentence: "Riley pedalled so hard that his lunchbox bounced out of the basket.",
          },
          {
            type: "inference",
            q: "How did Riley feel when he reached the gate?",
            options: [
              "Frightened, but laughing about it",
              "Angry with his dad",
              "Too tired to speak",
              "Eager to ride past the tree again",
            ],
            answer: 0,
            because: "Laughing and shaking at the same time shows he was scared and amused together.",
            sentence: "When he reached our gate, he was laughing and shaking at the same time.",
          },
          {
            type: "mainIdea",
            q: "What is this story mostly about?",
            options: [
              "Magpies swoop to protect their nests, so people should give them room",
              "Bike helmets should always be worn on the way to school",
              "Cardboard is strong enough to stop a bird attack",
              "Birds make dangerous pets for children",
            ],
            answer: 0,
            because:
              "The story explains the swooping and ends by giving the bird space to protect its babies.",
            sentence:
              "We still walked past quietly, because the bird had babies up there and it only wanted them to be safe.",
          },
        ],
      },
      {
        slug: "why-wombat-poo-is-cube-shaped",
        year: 3,
        genre: "information",
        title: "Why a Wombat's Droppings Are Cubes",
        text: [
          "Wombats are stocky Australian animals that dig long burrows with their strong front claws. They sleep during the day and come out at night to eat grass, roots and bark. A wombat will often dig several burrows and move between them, and one burrow system can run more than twenty metres under a paddock.",
          "A wombat's droppings are shaped like small cubes. Most animals make round or lumpy droppings, so the cubes are unusual. Scientists have found that the inside of a wombat's intestine squeezes unevenly. Some parts stretch more than others, and that presses the waste into a cube.",
          "The shape turns out to be useful. A wombat leaves its droppings on rocks, logs and grass to mark where it lives. Round droppings would roll away, but a cube stays where it is placed. That means a wombat can leave a message for other wombats and walk away from it.",
        ],
        gloss: [
          ["stocky", "short and strongly built"],
          ["burrows", "holes dug in the ground to live in"],
        ],
        questions: [
          {
            type: "literal",
            q: "What do wombats use to dig their burrows?",
            options: ["their strong front claws", "their flat tails", "their teeth", "their back legs"],
            answer: 0,
            because: "The passage says they dig long burrows with their strong front claws.",
            sentence:
              "Wombats are stocky Australian animals that dig long burrows with their strong front claws.",
          },
          {
            type: "literal",
            q: "Where does a wombat leave its droppings?",
            options: ["on rocks, logs and grass", "inside its burrow", "in a stream", "under a fence"],
            answer: 0,
            because: "The third paragraph says the droppings go on rocks, logs and grass.",
            sentence: "A wombat leaves its droppings on rocks, logs and grass to mark where it lives.",
          },
          {
            type: "inference",
            q: "Why is a cube shape better than a round dropping for a wombat?",
            options: [
              "It stays where the wombat put it",
              "It is easier for the wombat to dig",
              "It keeps the burrow warm",
              "It tastes better to other animals",
            ],
            answer: 0,
            because: "If round droppings roll away, a cube must be the shape that stays put.",
            sentence: "Round droppings would roll away, but a cube stays where it is placed.",
          },
          {
            type: "mainIdea",
            q: "Why did the writer include the last paragraph?",
            options: [
              "To explain why the odd shape is useful to the wombat",
              "To describe what wombats eat at night",
              "To show how long a wombat takes to dig",
              "To warn readers to stay away from wombats",
            ],
            answer: 0,
            because: "The paragraph moves from how the cube forms to why the shape matters.",
            sentence: "The shape turns out to be useful.",
          },
        ],
      },
      {
        slug: "our-playground-needs-a-shade-sail",
        year: 3,
        genre: "persuasive",
        title: "Our Playground Needs Shade",
        text: [
          "Every lunchtime, our playground is the hottest place in the school. The asphalt in front of the library has no shade at all. By the second half of lunch, most children are sitting in the corridor instead, because the floor there is cooler than the seats outside.",
          "Our school could fix this with one shade sail. A shade sail is a piece of strong fabric stretched over posts. It blocks most of the sun while letting air move through. One sail over the library seats would turn a hot patch of asphalt into a place where children can sit all year.",
          "Some people say shade sails cost too much. But a sunburnt child misses more school days than a sail costs. Teachers already tell us to wear hats and to sit in the shade. How can we follow that rule when there is no shade to sit in? I believe the school should order one sail before next summer, and I ask the school council to vote for it at their next meeting.",
        ],
        gloss: [
          ["asphalt", "the hard dark surface used for roads and paths"],
          ["council", "a group of people who make decisions for a school or town"],
        ],
        questions: [
          {
            type: "literal",
            q: "Which part of the playground has no shade at all?",
            options: [
              "the asphalt in front of the library",
              "the corridor",
              "the seats near the gate",
              "the oval",
            ],
            answer: 0,
            because: "The first paragraph names the asphalt in front of the library.",
            sentence: "The asphalt in front of the library has no shade at all.",
          },
          {
            type: "literal",
            q: "What is a shade sail made of?",
            options: [
              "strong fabric stretched over posts",
              "wooden boards joined together",
              "metal sheets on a frame",
              "planted trees",
            ],
            answer: 0,
            because: "The writer describes a shade sail as strong fabric stretched over posts.",
            sentence: "A shade sail is a piece of strong fabric stretched over posts.",
          },
          {
            type: "inference",
            q: "Why does the writer mention the rule about hats and shade?",
            options: [
              "To show children are asked to do something they cannot do",
              "To prove that hats are too expensive",
              "To explain how a shade sail is built",
              "To show that teachers do not care about sunburn",
            ],
            answer: 0,
            because: "The question that follows the rule points out there is nowhere shaded to sit.",
            sentence: "How can we follow that rule when there is no shade to sit in?",
          },
          {
            type: "mainIdea",
            q: "What is the writer trying to do?",
            options: [
              "Persuade the school council to buy a shade sail",
              "Explain how shade sails are made",
              "Describe a hot lunchtime at school",
              "Thank the council for the library seats",
            ],
            answer: 0,
            because: "The last sentence asks the council to vote for the sail.",
            sentence: "I ask the school council to vote for it at their next meeting.",
          },
        ],
      },
      {
        slug: "the-night-the-possum-came-in",
        year: 3,
        genre: "narrative",
        title: "The Night the Possum Came In",
        text: [
          "Our lounge room has a big window that does not shut properly. On Tuesday night it was open just enough for a possum to squeeze through. Nobody saw it happen. We only knew because something knocked the fruit bowl off the bench at eleven o'clock.",
          "Dad turned on the light and there it was, sitting on top of the bookshelf, holding half a banana. It had a baby on its back. The baby's head was poking out of the fur, looking around as if it owned the house.",
          "Getting a possum out of a house is not easy. We could not chase it, because it would have run behind the fridge and stayed there all night. Instead, Dad opened the back door, turned off the light and we all sat still in the kitchen. After a long time the possum climbed down, crossed the carpet slowly and went out into the yard. We shut the window properly that night, and now the fruit bowl lives in the cupboard.",
        ],
        gloss: [
          ["squeeze", "press through a small space"],
          ["bench", "the long work surface in a kitchen"],
        ],
        questions: [
          {
            type: "literal",
            q: "What was the possum holding when Dad turned on the light?",
            options: ["half a banana", "the fruit bowl", "a baby's bottle", "a book"],
            answer: 0,
            because: "The second paragraph says it was holding half a banana.",
            sentence:
              "Dad turned on the light and there it was, sitting on top of the bookshelf, holding half a banana.",
          },
          {
            type: "literal",
            q: "How did the family get the possum to leave?",
            options: [
              "They opened the back door and turned off the light",
              "They chased it with a broom",
              "They carried it outside in a box",
              "They left the window open",
            ],
            answer: 0,
            because: "The last paragraph describes opening the door and switching off the light.",
            sentence: "Dad opened the back door, turned off the light and we all sat still in the kitchen.",
          },
          {
            type: "inference",
            q: "Why did the family sit still instead of chasing the possum?",
            options: [
              "They thought it would hide somewhere out of reach",
              "They wanted to take a photo of it",
              "They were waiting for the baby to wake up",
              "They could not see where it had gone",
            ],
            answer: 0,
            because: "The passage says chasing it would have sent it behind the fridge for the night.",
            sentence:
              "We could not chase it, because it would have run behind the fridge and stayed there all night.",
          },
          {
            type: "mainIdea",
            q: "What is this story mostly about?",
            options: [
              "A family quietly letting a possum find its own way out",
              "How to look after a baby possum",
              "Why kitchen windows should be locked",
              "The food a possum likes best",
            ],
            answer: 0,
            because: "The family make the room calm and let the possum leave by itself.",
            sentence:
              "After a long time the possum climbed down, crossed the carpet slowly and went out into the yard.",
          },
        ],
      },
      {
        slug: "the-bushfire-drill",
        year: 4,
        genre: "narrative",
        title: "The Bushfire Drill",
        text: [
          "The siren went off during maths, which was the worst possible time because we were halfway through a test. Mr Ilic did not look up from his desk. He simply said it was a drill, and that nobody was to talk. We had practised this eleven times since February.",
          "Outside, the air smelled like smoke and the sky above the oval was the colour of weak tea. That was when some of us stopped believing it was a drill. A drill day has blue sky. This one did not. Mr Ilic walked backwards in front of the line, counting heads at every gate.",
          "We sat on the floor of the gym for forty minutes with the doors shut. Mrs Tan read out names and we answered, and the answering got faster each time. Nobody had their bag, so nobody had a phone. We played a clapping game that we had not played since Year 1.",
          "At three o'clock the principal told us the fire was twelve kilometres away and moving the other way. The smoke had come from a burn-off that got away. On the bus home, Priya said the strangest part was how quiet everyone was at the gym doors. A drill is just a drill until the sky changes colour.",
        ],
        gloss: [
          ["siren", "a loud warning sound"],
          ["burn-off", "a controlled fire lit on purpose to clear land"],
        ],
        questions: [
          {
            type: "literal",
            q: "How many times had the class practised the drill?",
            options: ["eleven times", "four times", "twelve times", "forty times"],
            answer: 0,
            because: "The first paragraph gives the number of practices since February.",
            sentence: "We had practised this eleven times since February.",
          },
          {
            type: "literal",
            q: "Where did the students wait during the drill?",
            options: [
              "on the floor of the gym",
              "in the corridor",
              "on the oval",
              "in the bus",
            ],
            answer: 0,
            because: "The third paragraph describes sitting in the gym with the doors shut.",
            sentence: "We sat on the floor of the gym for forty minutes with the doors shut.",
          },
          {
            type: "inference",
            q: "Why did some students stop believing it was only a drill?",
            options: [
              "The sky was full of smoke, which never happens on a drill day",
              "Mr Ilic forgot to tell them what to do",
              "The siren went off during a test",
              "The fire was twelve kilometres away",
            ],
            answer: 0,
            because: "Smoke and a tea-coloured sky are what made the practice feel real.",
            sentence: "A drill day has blue sky. This one did not.",
          },
          {
            type: "mainIdea",
            q: "What is this story mainly about?",
            options: [
              "A practice drill that stopped feeling like a practice",
              "How to leave a classroom during a fire",
              "Why the class was sitting a maths test",
              "The bus trip home after school",
            ],
            answer: 0,
            because: "The smoke turns an ordinary drill into a morning nobody forgets.",
            sentence: "That was when some of us stopped believing it was a drill.",
          },
        ],
      },
      {
        slug: "why-a-beach-changes-shape",
        year: 4,
        genre: "information",
        title: "Why a Beach Changes Shape",
        text: [
          "A beach looks as if it never changes, but it moves all the time. Every wave that runs up the sand carries grains with it. When the water slides back, it takes some grains out to sea and leaves others behind. A single grain might be a splinter of shell, a fleck of quartz or a piece of worn rock, and moving water sorts them by size as it goes.",
          "Most sand travels along the beach rather than straight out to sea. Waves usually arrive at a slight angle. Each one pushes sand a little way up the beach, and the water running back drags it down again at a different angle. Over thousands of waves the sand creeps along the shore in one direction. People who study coasts call this longshore drift.",
          "Storms do the fastest work. A big low pressure system sends waves that are taller and stronger, and these lift sand off the beach and drop it in deeper water. A beach can lose a metre of sand in a single night. The sand is not gone, though. Weeks of gentle weather slowly push it back onto the shore.",
        ],
        gloss: [
          ["drift", "a slow movement in one direction"],
          ["angle", "the slant at which one thing meets another"],
        ],
        questions: [
          {
            type: "literal",
            q: "What do people who study coasts call sand creeping along the shore?",
            options: ["longshore drift", "a low pressure system", "gentle weather", "a sand grain"],
            answer: 0,
            because: "The second paragraph names the movement of sand along the shore.",
            sentence: "People who study coasts call this longshore drift.",
          },
          {
            type: "literal",
            q: "What kind of waves lift sand off the beach in a storm?",
            options: [
              "taller and stronger waves",
              "smaller and faster waves",
              "waves that arrive at an angle",
              "waves that carry seaweed",
            ],
            answer: 0,
            because: "The passage says a low pressure system sends taller, stronger waves.",
            sentence:
              "A big low pressure system sends waves that are taller and stronger, and these lift sand off the beach and drop it in deeper water.",
          },
          {
            type: "inference",
            q: "What happens to the sand a storm carries into deeper water?",
            options: [
              "Gentle weather brings it back to the shore",
              "It stays in deep water for ever",
              "It is carried to another beach",
              "It turns into rock",
            ],
            answer: 0,
            because: "The text says the sand is not gone and calm weather returns it.",
            sentence: "Weeks of gentle weather slowly push it back onto the shore.",
          },
          {
            type: "mainIdea",
            q: "What is the main idea of this text?",
            options: [
              "A beach's sand is always on the move, and storms move it fastest",
              "Beaches should be protected from waves",
              "Sand is made from broken shells and rock",
              "Longshore drift only happens in winter",
            ],
            answer: 0,
            because: "Every paragraph explains a way the sand moves, ending with the fastest way.",
            sentence: "A beach looks as if it never changes, but it moves all the time.",
          },
        ],
      },
      {
        slug: "why-our-street-needs-a-forty-sign",
        year: 4,
        genre: "persuasive",
        title: "Why Our Street Needs a 40 Sign",
        text: [
          "Every morning, about two hundred children walk to Riverview Primary along Kestrel Street. The street has no footpath on the eastern side, so children walk on the road beside the parked cars. The speed limit there is 50 kilometres an hour.",
          "Fifty is too fast for a street with no footpath. A car travelling at fifty kilometres an hour covers fourteen metres in one second. A child who steps out from between two parked cars gives a driver no time at all. On our street the cars are parked close together, and the gaps between them are exactly where children cross.",
          "Some drivers will say a 40 sign makes no difference, because people break speed limits anyway. That argument does not survive a look at the numbers. When the limit near the shops was dropped to 40, the number of cars going over 50 fell by more than half. A sign does not stop every driver. It stops enough of them to matter to a child on foot.",
          "The council is taking comments until the end of the month. I am asking every family on Kestrel Street to send one short letter. Two hundred children walk this street twice a day, and a lower limit is the cheapest safety measure the council will ever be offered.",
        ],
        gloss: [
          ["footpath", "the paved path beside a road where people walk"],
          ["measure", "an action taken to fix a problem"],
        ],
        questions: [
          {
            type: "literal",
            q: "What is the speed limit on Kestrel Street now?",
            options: [
              "50 kilometres an hour",
              "40 kilometres an hour",
              "60 kilometres an hour",
              "30 kilometres an hour",
            ],
            answer: 0,
            because: "The first paragraph states the current limit.",
            sentence: "The speed limit there is 50 kilometres an hour.",
          },
          {
            type: "literal",
            q: "How far does a car travel in one second at fifty kilometres an hour?",
            options: ["fourteen metres", "four metres", "forty metres", "half a kilometre"],
            answer: 0,
            because: "The second paragraph gives the distance covered in one second.",
            sentence: "A car travelling at fifty kilometres an hour covers fourteen metres in one second.",
          },
          {
            type: "inference",
            q: "Why does the writer mention the limit near the shops?",
            options: [
              "To show a lower limit really does slow drivers down",
              "To prove the shops are busier than the school",
              "To explain where the council meets",
              "To suggest the school should move",
            ],
            answer: 0,
            because: "The drop in cars speeding is evidence that a sign changes behaviour.",
            sentence:
              "When the limit near the shops was dropped to 40, the number of cars going over 50 fell by more than half.",
          },
          {
            type: "mainIdea",
            q: "What does the writer want readers to do?",
            options: [
              "Send the council a letter asking for a 40 sign",
              "Walk on the western side of the street",
              "Stop parking cars on Kestrel Street",
              "Drive more slowly to the shops",
            ],
            answer: 0,
            because: "The final paragraph asks each family to write one short letter.",
            sentence: "I am asking every family on Kestrel Street to send one short letter.",
          },
        ],
      },
      {
        slug: "the-cardboard-boat-race",
        year: 4,
        genre: "narrative",
        title: "The Cardboard Boat Race",
        text: [
          "The rule for the cardboard boat race was simple: one sheet of cardboard, one roll of tape, and no paint. The boat had to carry one person across the pool and back. Last year the Year 6 boat sank in four seconds, and the whole school had talked about it for a week.",
          "Lena drew the plan on the back of her hand. We would fold the sheet into a long box, tape every edge twice, and keep the base flat instead of pointed. A pointed bow looks faster, she said, but a flat end pushes water away without tearing the cardboard.",
          "We built it in the art room at lunchtime. It took three rolls of tape, which was against the rules, so we pulled half of it off again and taped only the seams. The boat looked like a shoebox that had been in a fight. On race day it held water at the first corner, and Lena bailed with a yoghurt container while paddling with the other hand.",
          "We came third. Mr Okafor said it was the first boat in eleven years to finish with water inside it. I still think about Lena's flat base and the twelve boats that had pointed ones. Nine of them sank before the first turn.",
        ],
        gloss: [
          ["bow", "the front end of a boat"],
          ["seams", "the lines where two edges are joined"],
        ],
        questions: [
          {
            type: "literal",
            q: "How much tape did the rules allow?",
            options: ["one roll", "three rolls", "half a roll", "as much as you liked"],
            answer: 0,
            because: "The rules list one sheet of cardboard and one roll of tape.",
            sentence:
              "The rule for the cardboard boat race was simple: one sheet of cardboard, one roll of tape, and no paint.",
          },
          {
            type: "literal",
            q: "What did Lena use to bail out the water?",
            options: ["a yoghurt container", "a bucket", "her hands", "a shoebox"],
            answer: 0,
            because: "The third paragraph says she bailed with a yoghurt container.",
            sentence:
              "On race day it held water at the first corner, and Lena bailed with a yoghurt container while paddling with the other hand.",
          },
          {
            type: "inference",
            q: "Why did Lena want a flat end on the boat instead of a pointed one?",
            options: [
              "A flat end pushes water aside without tearing the cardboard",
              "A flat base is easier to tape",
              "A flat base looks faster in the water",
              "The rules did not allow a pointed base",
            ],
            answer: 0,
            because: "Lena explains that a flat end keeps the cardboard from tearing.",
            sentence:
              "A pointed bow looks faster, she said, but a flat end pushes water away without tearing the cardboard.",
          },
          {
            type: "mainIdea",
            q: "What is this story mainly about?",
            options: [
              "A team whose careful plan beat boats that only looked fast",
              "How to build a boat that never sinks",
              "A race that was cancelled because of rain",
              "Why tape is not allowed at school",
            ],
            answer: 0,
            because: "The ending contrasts the flat base with nine pointed boats that sank.",
            sentence: "I still think about Lena's flat base and the twelve boats that had pointed ones.",
          },
        ],
      },
    ],
  };
})(window);
