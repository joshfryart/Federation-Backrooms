// Career episodes: one story, told across one day at work (js/career.js runs the day, this says what happens in it). Pure logic: no three.js, no DOM.
//   nextEpisode(file)          the episode this file plays today, or null for an ordinary day
//   new LostProperty(D)        D = the CareerDuty it steers. State lives in .s (plain data), so it saves and loads at any moment
//     .next()                  the next order your boss has for you, or null (stage work, trouble, fix)
//     .closed(how)             that order is over; .tick(dt) moves time; .enter(room) you walked into a room
//     .card() / .choose(id)    a scene on a card and what you answer. The game is paused while one shows
//     .people()                who has something to tell you this evening; .choicesFor(p) / .answer(p, id) in the talk screen
//     .turnIn()                true when the night is not over yet (something happens instead)
// Lost Property: a container adrift for 31 years is towed in, and small things go missing. Stages: work, evening, trouble, fix, close, done.
import { hash01 } from './clock.js';
import { workDoing } from './talk.js';

const COUNT = (n) => ['None', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven'][n];
const LIVE = (p) => p && !['dead', 'corpse', 'evacuated'].includes(p.status);
export const EPISODES = ['lost_property'];
export const EP_POINTS = { clue: 5, kind: 5, tell: 30, bridge: 30, quiet: 30, cut: 15, other: 0, sleeper: -5, found: -20 };
export const SLEEPERS = 11;
const LATE_EVENING = 600, CALL_IN = 40;   // seconds: an evening nobody hurries; from the second story to the alarm
const STAGES = ['work', 'evening', 'trouble', 'fix', 'close', 'done'], CARDS = ['open', 'tag', 'inside', 'choice', 'result', 'wake', 'end'], CHOICES = ['cut', 'tell', 'bridge', 'quiet', 'other'];

export const nextEpisode = (file) => EPISODES.find(id => !file?.story?.done?.some(d => d.id === id)) || null;

// What your job adds to the story: a real round of your own post (assets/data/duties.json), what it is called today, and how your boss puts it.
//   work: bringing the container in.   fix: eleven sleepers have to reach sickbay
//   here: it is in the cargo bay already when your day begins (the others see it after their first job)
// what your boss makes of it once that first job is done properly: the answer to what they asked, and a clue
const RESULT = {
  yeoman: 'Every section told? Good. Now they will all want to see it.', deck: 'Not a bolt on that floor. Good. Here it comes.', ttech: 'It came through in one piece. The scale says it is heavier than an empty box should be.',
  comp: 'So the core knows her. The USF Marigold, lost thirty-one years ago. I was hoping for a duller answer.', eps: 'It is reading now. A trickle, just as we set it, and not a drop more. So whatever makes the lights dip, it is not that box.', dc: 'The seals are good. I still do not like it. Thank you.',
  guard: 'The brig is ready. Let us hope we feel silly about it tomorrow.', lab: 'Nothing grew. Nothing at all. Somebody has kept that box very clean.', medtech: 'Clean air, and fresh. After thirty-one years. That is not how air behaves.',
  cook: 'They run again, and then they are slow again. Something is drinking their power. That is not your fault.', rep: 'So the food units are fine, and something is taking their power. Keep that in mind for me.', cargo: 'That will hold. Is it me, or is the floor warm under it?', holo: 'There she is. The Marigold. Leave the plans open for me, will you?',
};
export const PARTS = {
  yeoman: { work: ['relay_messages', 'Tell every section about the container', 'I want every section told that we are taking a container aboard.'],
    fix: [['log_and_roster', 'Find eleven people to carry pods', 'Go through the roster and find me people who can carry. All of them.'], ['schedule_brief', 'Give every pod its turn', 'Five still to go, and two ways up. Make me a list, who goes when, and go through it with me.']] },
  deck: { work: ['preflight_walkaround', 'Clear the bay floor for the container', 'It comes in through the shuttlebay. I want nothing loose on that floor.'],
    fix: [['cargo_sled', 'Load the first pods onto sleds', 'Get those pods onto the sleds, get them moving, and keep them level.'], ['bay_door_check', 'Keep the bay warm and sealed', 'The sleds go up by way of the shuttlebay. It has to hold its air and its heat.']] },
  ttech: { work: ['pad_diagnostic', 'Get the pads ready to shift the container', 'It is too heavy to drag. We shift it to the cargo bay by transporter, so the pads must be perfect.'],
    fix: [['pattern_buffer_flush', 'Clear the buffers for eleven people', 'Some of them are too weak to be carried. We beam those, one at a time, through clean buffers.'], ['power_draw_check', 'Hold the pad power steady', 'If the power dips with somebody in the beam, we lose them. Watch the feed.']] },
  comp: { work: ['backup_rotate', 'Look the container up in the core', 'There is a registry number under all that dust. Load the old ship records and see if the core knows it.'],
    fix: [['relay_check', 'Patch the pods into sickbay’s screens', 'The pods speak a language thirty years old. Make sickbay’s screens understand it.'], ['core_sweep', 'Free up the core for the pods', 'Sickbay needs all the computer it can get. Clear out whatever is not keeping someone alive.']] },
  eps: { here: true, work: ['load_balance', 'Give the container a power feed', 'It has a warm core and a dead cell. Give it a trickle so we can read it, and balance the rest.'],
    fix: [['swap_worn_tap', 'Build a tap that fits the old pods', 'Their plugs are thirty years out of date. Make one that fits.'], ['junction_round', 'Hold the line to sickbay', 'Every one of those pods hangs on a single line, and the line starts here. Go round every tap on it and do not let it trip.']] },
  dc: { work: ['seal_rounds', 'Check the cargo bay seals', 'I do not trust anything that has been outside for thirty years. Check the bay seals before it comes in.'],
    fix: [['locker_audit', 'Bring breathers for eleven', 'They will wake up gasping. Breathers, eleven of them, and check every gauge.'], ['suppression_test', 'Make the coolant lines safe', 'Those pods leak old coolant. Make sure it goes nowhere near a hot pipe.']] },
  guard: { work: ['door_watch', 'Get the brig ready, just in case', 'Something strange is coming aboard, and nobody knows what is in it. I want the brig manned and its force field checked.'],
    fix: [['corridor_round', 'Keep the crew out of the way', 'Half the crew wants to see those pods. Walk the crew quarters, and keep people there until the last one is through.'], ['armory_check', 'Lock the weapons away', 'Eleven frightened strangers are about to wake up. I want every weapon counted and locked away.']] },
  lab: { here: true, work: ['contamination_check', 'Make sure the lab is clean for the swabs', 'We swabbed the container before anybody touched it. If something grows, I want to know it came from out there and not from our own benches.'],
    fix: [['process_samples', 'Test the sleepers’ blood', 'The doctor needs to know what has kept them asleep. Run their blood, and run it right.'], ['calibrate_bench', 'Set the bench for thirty-year-old medicine', 'Their drugs are older than you are. Set the bench so we can copy them.']] },
  medtech: { here: true, work: ['sample_run', 'Test the air inside the container', 'Before anybody opens that thing, I want its air in a bottle and the bottle in the lab.'],
    fix: [['sterile_sweep', 'Make eleven beds ready', 'We do not have eleven beds. Make eleven beds.'], ['vitals_round', 'Watch the sleepers wake', 'Go from one to the next and do not stop. If a number moves, shout.']] },
  cook: { here: true, work: ['replicator_stock', 'Get the food units going again', 'Cargo is working through its break to tie this thing down, and the food units have picked today to run slow. Get them going. Nobody lifts on an empty stomach.'],
    fix: [['meal_service', 'Make soup for eleven', 'They have not eaten for thirty-one years. Thin soup, and a great deal of it.'], ['galley_clean', 'Turn the galley into a waiting room', 'Sickbay is full. The ones who can sit up come here, so I want it spotless.']] },
  rep: { work: ['pattern_diagnostics', 'Find out why the replicators run slow', 'Ever since that container came near us the food units have been slow. Find out why.'],
    fix: [['industrial_queue', 'Print couplings for the old pods', 'Nobody has made these couplings for twenty years. Print them.'], ['feedstock_count', 'Find enough stock for blankets', 'Eleven blankets, eleven sets of clothes. See that we have the stock for it.']] },
  cargo: { here: true, work: ['secure_load', 'Strap the container down', 'It is in the cargo bay and it is not strapped down. You will learn how I feel about that.'],
    fix: [['stage_transfer', 'Get the pads ready for the pods', 'The weak ones go by transporter, and what keeps them alive goes along in crates. Set those on their marks, and strap down whatever can slide.'], ['restock_stores', 'Find blankets and water', 'Everything warm in stores goes to sickbay. Dig it out and put it in front, so the carriers can grab it.']] },
  holo: { work: ['archive_audit', 'Find the plans of the Marigold', 'The markings look like the USF Marigold. See if the archive still has her plans.'],
    fix: [['session_reset', 'Turn the holo-playroom into a ward', 'Sickbay is full. Give me a warm, quiet room with places to lie down.'], ['interlock_check', 'Make the holo-ward safe', 'Sick people will be lying in there. Every safety on, and I want to see the log.']] },
};
// who knows something, where they spend the evening, and what they know
const CAST = {
  galley: { who: ['cook', 'galley', 'rep'], room: 'mess', label: 'Ask about the ladle',
    ask: ['I hear something went missing here?', 'The good ladle. It hangs right there, every night. Now there is a tag on the hook, very polite. And listen: twice today I heard something small walking inside the wall. Not a rat. Rats do not hum.'],
    offer: ['Can I help you look?', 'Would you? Nobody else even believed me. Thank you. If you ever need something from the galley, you come to me.'],
    kind: 'Help them look', favour: 'switches off every oven in the galley. A minute later a thick yellow cable comes down through the ceiling, smelling of onions, and life support has its power back.' },
  power: { who: ['eps', 'reactor', 'env', 'ace'], room: 'lounge', label: 'Ask about the power',
    ask: ['Do you know why the lights dip?', 'I have been chasing it all day. Something is drinking our power, a sip at a time. And it stops. Every time I open the panel and look, it stops. As if it did not want to be a bother.'],
    offer: ['I will keep my eyes open for you.', 'That would help. And if you ever need a line run somewhere without a lot of questions, well. I owe you one now.'],
    kind: 'Offer to keep watch', favour: 'does not ask why. A minute later a cable comes down through the ceiling, humming, and life support has its power back.' },
  hold: { who: ['qm', 'cmo', 'counsel', 'so', 'cargo'], room: 'mess', label: 'Ask about the container',
    ask: ['What do you make of the container?', 'Those markings. The USF Marigold. She was lost thirty-one years ago, with everyone aboard. I knew someone on her. We were going to open a bakery. I keep walking past that box, and I keep thinking I should knock.'],
    offer: ['Do you want to talk about it?', 'You are kind to ask. Not tonight, I think. But sit with me a minute. There. That helped more than you know.'],
    kind: 'Offer to listen', favour: 'is quiet for a moment. “The Marigold,” they say. “I am coming.” A minute later a cable comes down through the ceiling, with every spare power cell they could sign for at the other end, and life support has its power back.' },
};
// what the rest of the crew say about it when you stop for small talk: today by stage, and the morning after by what you did
const LOST = ['reading lamp', 'left slipper', 'screwdriver', 'tea strainer', 'hairbrush', 'pocket mirror', 'sewing kit', 'soup spoon'];   // {it}: one thing for each of them, all day
const TALK = {
  work: ['Did you hear? They pulled a cargo container out of the dark. Thirty-one years it was out there.', 'I cannot find my {it}. I had it last night. Who borrows a {it}?', 'There is a very old container coming aboard, or it is here already. I would like to know what is in it.'],
  evening: ['My {it} is gone, and there is a tag where it was. Very polite, for a thief.', 'I walked past that container today. I could swear it was humming.', 'The lights dipped again. It is always just after I stop thinking about it.'],
  trouble: ['It is that container, I hear. Go on, do not stop for me.', 'Is it getting stuffy in here, or is that only me?', 'Life support, of all things. I am trying to breathe slowly.'],
  fix: ['Eleven people, in a cargo container! And I walked past it twice.', 'I gave them my good blanket. They need it more than I do.', 'Is it true? People? All that time?'],
  race: ['Those pods are on battery, I hear. Do not let me hold you up.', 'I gave them my good blanket. I hope they are in time to need it.', 'People. There were people in there. Go, go.'],
  close: ['All eleven lived. I had to sit down for a minute when I heard.', 'A small robot just gave me back my {it}. It said sorry, and then it said thank you.', 'One of them asked me for the news. I did not know where to begin.'],
  dark: ['All eleven lived. I had to sit down for a minute when I heard.', 'There is a little robot standing in the dark in the cargo bay. It only did its job, you know.', 'One of them asked me for the news. I did not know where to begin.'],
  loss: ['Not all of them lived, I hear. It is very quiet tonight.', 'One of them asked me if everybody was awake. I said I would find somebody who knew.', 'Thirty-one years, and then a few minutes. I keep thinking about that.'],
};
// the people whose own work this is say it in their own way, by post (one line, or one for each of them), then by what they told you in the evening. A stage that is not here: TALK
const OWN = {
  xo: { work: 'Bringing that container in was a near thing. It took the tractor beam half the night.', trouble: 'The order is given. That container comes off our power, and soon.', fix: 'I passed that order on without a question. That was my job. I am not proud of it.' },
  ce: { evening: 'Something takes our power, a little at a time, and my boards cannot tell me where it goes.', trouble: 'Life support is running on what that container leaves us. My people are holding it.', fix: 'Eleven pods, and every plug on them is thirty years old. We will manage.' },
  ace: { trouble: 'So it was the container. I checked every panel on this ship but that one.' },
  reactor: { trouble: ['The core is fine. The power leaves here as it should, and then it goes into that box.', 'I can give them more power from here, but that container only drinks faster.'] },
  env: { evening: ['The air plant loses power for a second or two. I reset it, and then it does it again.', 'My filters keep stopping and starting. Air should not have the hiccups.'], trouble: ['Life support is my work, and it is starving. I have shut down every fan that can wait.', 'The air is good for a while yet. I have done the sum three times.'], fix: ['The air is coming back. Now I can lend a hand with those pods.', 'You can breathe normally again. That is what I tell myself, too.'] },
  eps: { trouble: 'The drain is in the cargo bay. I have moved all the power I can, and it is not enough.' },
  dc: { trouble: 'I have the breathers ready, in case the air gets any worse.', fix: 'Those old pods drip coolant. I go behind them with a cloth and a great deal of care.' },
  cos: { work: 'A box from nowhere, for our cargo bay. I would be happier if somebody had looked inside it first.', evening: 'All these reports of missing things, and one very polite thief. I have no suspects, and a neat pile of paper tags.', trouble: 'My people are keeping the way to the cargo bay clear. Go where you are needed.', fix: 'Eleven people, in a box I let aboard. I should have knocked.', close: 'My thief has given everything back and said sorry to everybody. I have closed the file.', dark: 'My thief was a little robot, keeping people alive. I have torn up the report.' },
  dep: { evening: 'I am writing down everything that goes missing. So far the thief has better handwriting than I do.', fix: 'I am keeping the way to sickbay clear. Everybody wants to help, and nobody wants to stand aside.' },
  armory: { fix: 'Every weapon is counted and locked away. Nobody should wake up to one of those.' },
  sec: { evening: 'I was told to keep an eye on that container. So far it has not done anything.', fix: 'I was told to keep an eye on that container. I did, and I never saw them.' },
  guard: { fix: 'That container was on my round. I shone a light on it and walked on.' },
  cmo: { work: 'I do not want that container opened before I know what is in its air.', trouble: 'Thin air is hard on people. Sickbay is ready if anybody feels faint.', fix: 'All eleven have a pulse, and I mean to keep it that way.', race: 'They are on battery, all eleven of them. Bring them to me, as fast as you can.', close: 'All eleven are stable. Two of them have asked for coffee, which I call a good sign.', loss: 'I could not save them all. I will sit with the others tonight.' },
  doc: { fix: ['Their hearts are getting quicker, a beat at a time. Slowly is good.', 'I had to look up the drugs in those pods. They were old when I was at school.'], race: ['Cold, slow and still with us. Keep them coming.', 'Every minute on that battery is one I have to win back here.'], close: ['Eleven sets of numbers, and I like every one of them.', 'They are sleeping now. The ordinary kind of sleep.'], loss: ['We did everything there was to do. It was not enough for all of them.', 'The ones who made it are sleeping now. The ordinary kind of sleep.'] },
  nurse: { fix: 'We do not have eleven beds. I have stopped counting and started moving furniture.', race: 'We do not have eleven beds, and I need them now. Mind your back.', close: 'One of them held my hand until she fell asleep. A real sleep, this time.' },
  medtech: { fix: 'I go from pod to pod and read the numbers out loud. They are good so far.', race: 'I go from pod to pod and read the numbers out loud. They are dropping.', close: 'Eleven good readings. I took them all twice, only to look at them.' },
  counsel: { fix: 'They will wake up thirty-one years late. I am thinking about what to say first.', close: 'Nobody should hear “thirty-one years” and be alone after it. I sit with them, one at a time.', loss: 'They ask me who is missing. I sit with them, one at a time.' },
  lab: { fix: 'Their blood is telling me what has kept them asleep. It takes its time about it.' },
  cso: { evening: 'After thirty-one years out there it should be as cold as space. It is warm, and I would like to know why.' },
  comms: { close: 'I am looking for their families. Some of the old addresses still answer.', loss: 'I am looking for their families. I have good news for some of them.' },
  tchief: { fix: 'The weakest ones come to sickbay by beam, one at a time. Nobody talks to me while I do it.' },
  cook: { fix: 'Thirty-one years without a meal, and they may only have soup. I told them the next one will be better.', close: 'I have not run out of soup yet, but it was close. They are not shy, those eleven.', loss: 'I made soup for eleven. I keep looking at what is left.' },
  galley: { fix: 'Soup for eleven. Thin, because they have not eaten for thirty-one years.', close: 'One of them is sitting in my galley with a bowl of soup. She asked for more salt.', loss: 'One of them is sitting in my galley with a bowl of soup. She has not said much.' },
  deck: { trouble: 'It is a box. My friends are breathing this air. I would have pulled that plug an hour ago.', fix: 'I said to pull the plug. You save the ship first, I still think so. I would not like to say it to those eleven.' },
  cargo: { trouble: 'I have had that container beside me since it came in. I only thought it was a noisy one.', fix: 'I walked round that container all day with a strap in my hand. I never put my ear to it.' },
};
const HOLD = { trouble: 'They want to cut that box off. I know, I know. The air comes first. I only wish somebody had knocked.', fix: 'I knew somebody on the Marigold. I have not dared to look at the faces yet.', close: 'My friend from the Marigold is awake. Thirty-one years, and we went straight back to talking about bread.', loss: 'My friend from the Marigold is alive. I do not know what to say to the others.' };
// at the container, looking for one face: before and after the first pods have gone up
const LOOKING = ['Third row, on the left. Is that her? No, the face is too young. Yes. Yes, that is her.', 'They have taken her up. I held one end of the pod. I said good evening to her, as if nothing had happened.'];
// the other two you could ask in the evening, once they know what it was
const KNOWS = {
  power: { trouble: 'So that is where it went. All day it was so polite about it. I should have listened to it, not chased it.', fix: 'It took a sip and said sorry. I have machines of my own with worse manners.', close: 'A small robot, switching it off every time I looked. I would hire it.', dark: 'It switched itself off every time I looked, so that nobody was bothered. And then we switched it off for good.' },
  galley: { trouble: 'Something is still humming in the wall. Quicker than before. I think it is frightened.', fix: 'So it was a ladle for eleven people. They can have it. They can have all my ladles.', close: 'It has promised me my ladle by tonight, polished. It asked if I was cross. How could I be cross?', done: 'It gave me my ladle back, polished. It asked if I was cross. How could I be cross?', dark: 'My ladle is back on its hook. I wish the one who borrowed it had brought it back.' },
};
const FAVOUR = 'I have no idea what cable you mean. How are they?';   // whoever sent you power without asking, when you say thank you too loudly
// Button, when you speak to it: one after the other
const BUTTON = {
  fix: ['Row two, place three is a light sleeper. Please carry him gently.', 'I counted them every night. Eleven. It was always eleven.', 'Am I in trouble? I left tags.', 'You have warm hands. That is good. They will like that.'],
  close: ['Good evening. I have eight things left to return. Is this your left boot?', 'They told me that I am off duty. I do not know how that is done.', 'I said good night to all of them. They said it back. That was new.', 'Somebody put us out there with a clean label and said that it would not be long. They were kind. They asked me not to say who.'],
  loss: ['I counted again. I would like to be wrong.', 'I said good night to all of them. Not everybody said it back.', 'They told me that I did well. I am still counting.'],
  dark: ['It does not answer. It is still standing where it stood every night.', 'You wipe the dust off its face. It is cold.'],
};
// the woman in the galley: cook of the Marigold's second watch. First what you gave her, then what she thinks of
const ELIN = {
  truth: 'Thirty-one years. I keep saying it, to see if it gets smaller.', gentle: 'It said good night to each of us. By name. Every night, I think.', sit: 'You did not say anything clever. Thank you for that.',
  all: ['I am Elin. I cooked for the second watch. This soup needs salt, but do not tell them.', 'Everything here is so bright. Did you do that, or is that how it is now?'],
  cook: 'I am Elin. I cooked for the second watch. Is this your soup? It needs salt. It is the best thing I have ever eaten.',
  awake: 'Button has asked me three times if I am warm enough. I am. Now I am.', dark: 'Button was always the last to go to sleep. Is somebody with it?', loss: 'Nobody has told me how many of us there are. I can count the bowls, though.',
};
const ON_THE_WAY = 'They say my friend is awake. I am walking as slowly as I can. What do I even say?';   // the same person, until they have reached sickbay
// and how they are, when you ask: once you have sat down with them, and from the alarm on
const HOLD_FEEL = { evening: 'Better. I had not said her name out loud in a long time.', trouble: 'If that box is what is hurting us, then it has to go. I know that. I do not have to like it.', fix: 'My hands are shaking. Give me something to carry.', close: 'I keep laughing, and then I have to sit down.', loss: 'Glad. And then I think of the others, and I have to sit down.' };
// your bunkmate and the blue mug: it is back on the shelf the morning after
const ASLEEP = { trouble: ['Is that the alert? Give me a moment. I was asleep.', 'I was asleep. Is it bad?'], fix: ['People? In that box? Am I still dreaming?', 'I was asleep. Did you say eleven people?'], close: ['All eleven? Good. Now I can sleep.', 'They told me before I lay down. All eleven. Good night.'] };
const ANYWHERE = ['xo', 'deck', 'ace', 'cos', 'sec', 'guard', 'cargo'];   // what the others say in the thick of it is about work: somebody who is off duty then talks like everybody else
const BUNK = { work: 'Still no mug. I am drinking out of a jar. If you see it, blue, with a chip in it.', evening: 'I have looked everywhere for that mug. I even looked in your boots.', close: 'I have stopped looking for that mug. They say that is when things come back.', after: 'My mug? On the shelf. It was there all along. I do not know what all the fuss was about.' };
// the captain, when somebody else is your boss: nobody on the bridge calls such a night uneventful
const CAPTAIN = {
  work: 'Thirty-one years adrift, and we are the ones who found it. I would like to know what is in it.',
  evening: 'All day I get reports of missing things, and every thief leaves a polite note. I would quite like to meet them.',
  trouble: 'I want that container off our power, and soon. If that is your job, do not stop for me.',
  fix: 'Eleven people. Every free bed and every free pair of hands goes to them now.', fixLoss: 'We have lost somebody. Every free pair of hands goes to the others now.',
  called: 'So you are the one who called. I wanted to see them for myself. Good evening, Crewman.',
  race: 'I gave that order, and I did not ask what was inside. Get them to sickbay. The rest of it is mine to carry.',
  dark: 'I gave an order tonight without asking what was in the box. You will not hear me do that again.',
  close: 'There are eleven people alive aboard tonight who were not on any list this morning. I like nights like this.',
  loss: 'I have letters to write tonight, and I do not know who is left to read them.',
};
// your boss, once they have given you your evening or your order: they do not chat about a quiet ship
const BOSS = {
  evening: 'You are off, and so am I. Go and hear what people are saying.',
  trouble: 'Later. That container comes first.',
  fix: 'Later. Eleven people come first.', fixLoss: 'Later. The ones who are still breathing come first.',
  close: 'All eleven. I have been through the list twice, to be sure.',
  loss: 'We did what we could. I keep telling myself that, so I am telling you too.',
};
const NEXT_DAY = {
  tell: ['You said what you saw, before you touched anything. I would like to think I would have.', 'They kept the power on because you called, I hear. One deck went dark for it, and nobody minded.'],
  bridge: ['So you called the captain yourself. Half the ship is talking about it.', 'I would never dare to call the bridge like that. I am glad you did.'],
  quiet: ['Nobody can tell me where the power for those pods came from. I am only saying that nobody can tell me.', 'You found them, I hear. Eleven people. How do you sleep after a day like that?'],
  found: ['Was that your cable in the ceiling? That is what the logs say. I would have done the same.', 'They found out about the cable, I hear. It was a good cable, though.'],
  cut: ['An order is an order, they say. I would not have liked to be the one at that handle.', 'You ran for those people yesterday. I saw you. Everybody did.'],
  other: ['They pulled the handle first and looked inside after. I keep thinking about that.', 'You helped to get them to sickbay, I hear. That was good work.'],
  guests: ['One of the Marigold people asked me for the news. I said, which year?', 'Somebody is teaching the Marigold people how the lifts work. It is taking a while.'],
  loss: ['Not all of the Marigold people woke up. We stood still for a minute this morning, in the cargo bay.', 'They read out all eleven names this morning, the living and the dead. I stopped to listen.'],
  button: ['That little robot has moved into a cabin with its people. It said good morning to me on the way there. By name.'],
  dark: ['They have carried that little robot off to wake it up, and nobody may disturb them. Nothing yet.'],
  box: ['The container is gone from the cargo bay. It is locked away until somebody finds out who sent it.'],
  hold: 'My friend from the Marigold was afraid to go to sleep last night. I sat there until it worked.',
  holdLoss: 'My friend from the Marigold asked me about the others this morning. I told her the truth. It took me a while.',
};
// your boss, first thing the morning after
const MORNING = {
  known: 'Good morning, {name}. You looked first, and then you called. I told that story at breakfast.', gaveUp: 'Good morning, {name}. You said you could not do it, and I should have asked you why. Next time I will.',
  tell: 'Good morning, {name}. You see? I have it right now. You looked first, and then you called. I told that story at breakfast.', bridge: 'Good morning, {name}. The captain said good morning to me by name. That is your doing. You were right, and I am over it. Mostly.',
  quiet: 'Good morning, {name}. Last night’s power log does not add up. I have decided not to add it up again.', found: 'Good morning, {name}. About that cable. It is in the log, we have talked about it now, and that is the end of it.',
  cut: 'Good morning, {name}. I did not sleep much. If I ever give you an order like that again, ask me what is inside.', other: 'Good morning, {name}. Next time you will not make it, tell me early. Then we look inside together.',
  loss: 'Good morning, {name}. I did not sleep either. We will take it slowly today.', faked: 'Good morning, {name}. Today I will look at your work before I sign for it. I think you know why.',
};
/** boss: who is asking today. Whoever has taken over since then remembers nothing of it. captain: they are still alive */
export function bossMorning(file, name, boss = null, captain = true) {
  const d = file?.story?.done?.find(x => x.id === 'lost_property' && x.day === file.day - 1); if (!d || !file.record?.some(r => /^Lost Property/.test(r.text)) || (boss && d.boss != null && d.boss !== boss.id)) return '';
  const k = d.faked ? 'faked' : d.saved < SLEEPERS ? 'loss' : d.found ? 'found' : d.choice === 'tell' && d.fresh === false ? 'known' : d.choice === 'other' && d.late === false ? 'gaveUp' : d.choice; return k === 'bridge' && !captain ? '' : (MORNING[k] || '').replace('{name}', () => name);
}
const some = (p, key, l) => l?.length ? l[Math.floor(hash01('talk', key, p.id) * l.length)].replaceAll('{it}', LOST[p.id % LOST.length]) : '';
/** the morning after a story: what this person says about it, or ''. close: your boss and the captain, who have had their say. A new face is not told what somebody else did */
export function dayAfter(file, p, close = false, bunk = false) {
  const d = file?.story?.done?.find(x => x.id === 'lost_property' && x.day === file.day - 1); if (!d) return ''; const you = !close && file.record?.some(r => /^Lost Property/.test(r.text)), lost = d.saved < SLEEPERS, said = (NEXT_DAY[d.found ? 'found' : d.choice] || []).filter(l => p.rank <= 2 || !/never dare/.test(l)); if (bunk && you) return BUNK.after; if (p.id === d.hold) return NEXT_DAY[lost ? 'holdLoss' : 'hold'];
  return some(p, d.id, [...(you ? lost ? said.slice(0, 1) : said : []), ...(lost ? NEXT_DAY.loss : []), ...NEXT_DAY.guests, ...NEXT_DAY.box, ...NEXT_DAY[d.button ? 'button' : 'dark']]);
}
/** who shares your cabin: D = the CareerDuty */
export function bunkOf(D) { if (D._bunk && LIVE(D._bunk) && D._bunk !== D.boss) return D._bunk; const seed = D.file?.crewSeed || 1, l = D.roster.people.filter(p => LIVE(p) && p !== D.player && p !== D.boss && p.rank === 0); return l.sort((a, b) => hash01('bunk', seed, a.id) - hash01('bunk', seed, b.id))[0] ? (D._bunk = l[0]) : D.boss; }
const KEYS = Object.keys(CAST);
const int = (v, lo, hi, d = 0) => { v = +v; return Number.isFinite(v) ? Math.max(lo, Math.min(hi, Math.round(v))) : d; };

export class LostProperty {
  constructor(D, state = null) {
    this.D = D; this.id = 'lost_property'; this.title = 'Lost Property'; this.s = state || { id: this.id, stage: 'work', n: 0, t: 0, card: 'open', heard: [], kind: [], mug: false, proof: false, named: false, fresh: !D.known && !D.file?.met?.includes(D.boss?.id), here: false, late: false, faked: false, said: null, choice: null, fast: false, saved: SLEEPERS, found: false, open: false, slow: false, out: 0, came: false, cold: false, calm: 0, met: false, boss: D.boss?.id ?? null };
    const ids = this.s.cast; this.cast = ids ? Object.fromEntries(KEYS.map(k => [k, this.people_[ids[k]]]).filter(x => x[1])) : this._cast(); this.s.cast = Object.fromEntries(Object.entries(this.cast).map(([k, p]) => [k, p.id]));   // the same three after a load, even if one of them has died
  }
  static clean(o) {
    if (!o || typeof o !== 'object' || !EPISODES.includes(o.id)) return null; const keys = (a) => KEYS.filter(k => Array.isArray(a) && a.includes(k));
    const s = { id: o.id, stage: STAGES.includes(o.stage) ? o.stage : 'work', n: int(o.n, 0, 9), t: int(o.t, 0, 1e5), card: CARDS.includes(o.card) ? o.card : null, heard: keys(o.heard), kind: [...new Set(Array.isArray(o.kind) ? o.kind : [])].filter(k => KEYS.includes(k)), mug: !!o.mug, proof: !!o.proof, named: !!o.named, fresh: !!o.fresh, here: !!o.here, late: !!o.late, faked: !!o.faked, said: ['truth', 'gentle', 'sit'].includes(o.said) ? o.said : null, choice: CHOICES.includes(o.choice) ? o.choice : null, fast: !!o.fast, saved: int(o.saved, 0, SLEEPERS, SLEEPERS), found: !!o.found, open: !!o.open, slow: !!o.slow, out: int(o.out, 0, SLEEPERS), came: !!o.came, cold: !!o.cold, calm: int(o.calm, 0, 1e5), met: !!o.met, boss: Number.isInteger(o.boss) ? o.boss : null, cast: o.cast && typeof o.cast === 'object' ? Object.fromEntries(KEYS.filter(k => Number.isInteger(o.cast[k])).map(k => [k, o.cast[k]])) : null };
    if (!s.choice && (['fix', 'close', 'done'].includes(s.stage) || ['result', 'wake', 'end'].includes(s.card))) { s.stage = 'trouble'; s.card = null; }   // a story cannot be past a choice nobody made
    return s;
  }
  toJSON() { return { ...this.s, heard: this.s.heard.slice(), kind: this.s.kind.slice(), cast: { ...this.s.cast } }; }

  // ---- who is in it
  get people_() { return this.D.roster.people; }
  get me() { return this.D.player; }
  get boss() { return this.D.boss; }
  get captain() { return this.people_.find(p => p.billet === 'co' && LIVE(p)) || this.people_.find(p => p.billet === 'xo' && LIVE(p)) || this.boss; }
  get bunk() { return bunkOf(this.D); }
  /** what your boss calls you on the first morning: somebody else's name */
  get wrong() { const mine = this.me.family || ''; const l = this.people_.map(p => p.family).filter(f => f && f !== mine && f !== this.boss?.family); return l.find(f => f[0] === mine[0]) || l[Math.floor(hash01('wrong', this.D.file?.crewSeed || 1) * l.length)] || 'Smith'; }
  _cast() {
    const used = new Set([this.me, this.boss, this.bunk]), out = {}, free = (f) => this.people_.find(x => LIVE(x) && !used.has(x) && f(x)), put = (k, p) => { if (p) { used.add(p); out[k] = p; } };
    for (const k of KEYS) put(k, CAST[k].who.map(b => free(x => x.billet === b)).find(Boolean));
    for (const k of KEYS) if (!out[k]) put(k, free(x => x.dept === this.me.dept && x.rank <= 2) || free(x => x.rank <= 2) || free(x => !['co', 'xo'].includes(x.billet)));   // nobody of that post is free: one of your own, then anybody but the captain and the First Officer
    return out;
  }
  /** what Button borrowed from you: how you find out, and the thing itself. A desk has no tools */
  get lent() { return this.me.billet === 'yeoman' ? ['You put your pens away', 'pen'] : ['You put your tools away', 'tool']; }
  get part() { return PARTS[this.me.billet] || PARTS.cargo; }
  /** the rounds your part of the story uses: the ordinary job of the morning is another one */
  get rounds() { const P = this.part; return [P.work, ...P.fix].map(r => r[0]); }
  get friend() { return this.cast[this._friendKey] || null; }
  get _friendKey() { return ['power', ...this.s.kind].find(k => this.s.kind.includes(k) && LIVE(this.cast[k])); }   // whoever offered you a line without questions comes first
  _go(stage) { Object.assign(this.s, { stage, n: 0, t: 0 }); if (stage === 'close') { this._told(); this.s.came = this.D.place?.room !== 'mess'; } this.D.emit({ type: 'career', what: 'stage', stage }); }
  _mark(points, label, how = 'story') { if (points) this.D._mark(points, label, how); }

  // ---- your orders
  get intro() { return 'The tractor beam caught a cargo container last night and pulled it up against our hull. It has been drifting out there for thirty-one years.'; }
  get welcome() { return `${this.s.fresh ? `Good, there you are. Crewman ${this.wrong}, is it?` : 'Good, you are here.'} We have a busy day. ${this.intro}`; }
  /** your boss is the captain (the yeoman's is): there is no chain to go up, and nobody to skip */
  get direct() { return this.boss === this.captain; }
  get _cut() {
    const up = this.people_[this.boss?.reportsTo], why = 'It is that container. It is drinking our power, and now life support is failing.';
    if (this.direct) return `${why} I could send this down through five people, but we do not have the time. So I am telling you: cut its power.`;
    return `${why} ${up?.billet === 'xo' ? 'The captain told the First Officer, the First Officer told me' : 'The captain gave the order, it came all the way down the line to me'}, and I am telling you: cut its power.`;
  }
  next() {
    const s = this.s, D = this.D, P = this.part, story = ([loop, label, say], x = {}) => ({ loop, label, say, ...x });
    if (s.stage === 'work') return s.n === 0 ? story(P.work) : { any: true };
    if (s.stage === 'trouble') return { place: 'cargo', label: 'Cut the power to the container', urgent: true, say: `Listen. ${this._cut}` };
    if (s.stage === 'fix') return story(P.fix[Math.min(1, s.n)], { urgent: s.choice === 'cut' || s.choice === 'other' || !s.fast, race: this.racing });
    return null;
  }
  /** the pods cannot wait: on battery, or weak because your boss took so long to believe you. Whoever comes late loses somebody */
  get racing() { const s = this.s; return s.stage === 'fix' && (s.choice === 'cut' || s.choice === 'other' || s.slow); }
  /** what your boss says to your first job, done properly and in time */
  get result() { const s = this.s; return s.stage === 'work' && s.n === 0 ? RESULT[this.me.billet] || '' : ''; }
  /** how many pods have left the container: six with the first job, the rest with the second. Never while you look (js/main.js) */
  get gone() { const s = this.s; return ['close', 'done'].includes(s.stage) ? SLEEPERS : s.stage === 'fix' && s.n > 0 ? 6 : 0; }
  /** an order is over: done, rushed, handed back, or given to someone else */
  closed(how, late = false) {
    const s = this.s, D = this.D, failed = ['lost', 'gave up'].includes(how);
    if (s.stage === 'work') { s.n++; if (s.n === 1) D.emit({ type: 'career', what: 'dip' }); else { s.card = 'tag'; this._go('evening'); } }
    else if (s.stage === 'trouble') { s.choice = 'other'; s.late = how !== 'gave up'; s.open = true; s.card = 'result'; this._mark(EP_POINTS.other, 'The container was opened without you'); this._go('fix'); }
    else if (s.stage === 'fix') {
      if (how === 'faked') s.faked = true;   // late or not, you signed for it
      if (this.racing && (failed || late)) { const n = failed ? 2 : 1; s.saved -= n; this._mark(EP_POINTS.sleeper * n, n === 1 ? 'One sleeper did not live' : 'Two sleepers did not live'); }
      else if (how === 'faked') { s.saved--; this._mark(EP_POINTS.sleeper, 'You signed for work nobody did. One sleeper did not live'); }
      if (++s.n >= 2) this._go('close');
    }
  }
  get tense() { const s = this.s; return ['trouble', 'fix'].includes(s.stage) || (['close', 'done'].includes(s.stage) && s.t < 180); }   // trouble enough aboard, and a moment's peace after it: nothing new happens to the ship (js/main.js eventsTick)
  /** from the evening until a while after the end: no raider, no call for help, no fire of the ship's own */
  get calmShip() { return this.s.stage === 'evening' || this.tense; }
  get off() { return ['evening', 'close', 'done'].includes(this.s.stage); }
  get offLine() {
    const s = this.s; if (s.stage === 'evening') return 'That will do for today. Things have been going missing all over the ship, so people are out and talking. Go and join them.';
    return s.saved === SLEEPERS ? 'All eleven are out, and all eleven are breathing. One of them is already sitting up in the galley. Go and see.' + (this.part.fix.some(f => this.D.did.some(d => d.label === f[1] && ['lost', 'gave up'].includes(d.how))) ? '' : ' You earned that.') : `We got ${COUNT(s.saved).toLowerCase()} of them to sickbay. One is sitting up in the galley. Go and see them. It helps.`;
  }
  tick(dt) {
    const s = this.s; if (this.D.crew) this.D.crew.quiet = this.tense; if (s.card) return; s.t += dt;   // quiet: no new mission in the middle of it
    if (s.stage === 'evening' && (s.t > LATE_EVENING || (s.heard.length >= 2 && s.t > (s.calm ||= Math.ceil(s.t + CALL_IN))))) this.alarm();
  }
  alarm() { this.s.calm = 0; this._go('trouble'); this.D.shift = 'duty'; this.D.wait = 5; this.D.emit({ type: 'career', what: 'alarm' }); }
  /** near: beside her; there: she is really in the room (js/main.js). Whoever does not go up to her is spoken to after a while. Whoever worked in the galley until just now sees the lights dip first, and then she sits there */
  enter(room, near = true, there = true) {
    const s = this.s; if (s.stage !== 'close' || s.card) return; if (room !== 'mess') { s.came = true; this.inAt = null; return; }
    if (!s.came) { if (s.t > 8) { s.came = true; this.inAt = s.t; this.D.emit({ type: 'career', what: 'dip' }); } return; }
    this.inAt ??= s.t; const here = s.t - this.inAt; if (s.t > 4 && here >= (this.inAt > 8 && near ? 3 : 0) && (there ? near || here > 14 : here > 40)) s.card = 'wake';
  }
  /** she and Button are in the galley: from when you were somewhere else, or once the scene has begun */
  get inGalley() { const s = this.s; return s.stage === 'done' || (s.stage === 'close' && (s.came || !!s.card || !!s.said)); }
  turnIn() { const s = this.s; if (s.stage === 'evening') { this.alarm(); return true; } if (s.stage === 'close') { s.card = 'end'; return true; } return false; }
  /** E at the container */
  touch() {
    const s = this.s, o = this.D.order; if (s.card) return null;
    if (s.stage === 'trouble' && o?.kind === 'place') { if (o.state === 'asked') this.D._take(); s.open = true; s.card = 'inside'; return null; }
    if (s.open) return s.stage === 'fix' ? s.out > 0 ? 'Six places are empty now. The other pods wait their turn.' : 'The pods are going to sickbay, one after another.' : s.choice === 'cut' || s.choice === 'other' ? 'Empty now, and cold. Button is still standing in front of it.' : 'Empty now. It is still warm inside.';
    return 'USF MARIGOLD, it says, in letters you can only just read under the dust. On the other door is a small shipping label, very clean. The metal is warm. Something inside hums, and stops when you listen.';
  }

  /** E at Button: { text, dark } */
  button() { const s = this.s, dark = s.choice === 'cut' || s.choice === 'other', at = dark ? 'dark' : ['close', 'done'].includes(s.stage) ? s.saved < SLEEPERS ? 'loss' : 'close' : 'fix', l = BUTTON[at]; this._b = this._b?.at === at ? { at, i: (this._b.i + 1) % l.length } : { at, i: 0 }; return { text: l[this._b.i], dark }; }
  /** E at the woman in the galley, after "What year is it?" */
  elin() { const s = this.s, dark = s.choice === 'cut' || s.choice === 'other', l = [ELIN[s.said] || ELIN.all[1], this.me.billet === 'cook' ? ELIN.cook : ELIN.all[0], ELIN[s.saved < SLEEPERS ? 'loss' : dark ? 'dark' : 'awake'], ...(s.said ? [ELIN.all[1]] : [])]; this._e = ((this._e ?? -1) + 1) % l.length; const t = l[this._e]; if (/I am Elin/.test(t)) s.met = true; return t; }

  // ---- the evening
  people() { const s = this.s; if (s.stage !== 'evening') return []; return KEYS.filter(k => LIVE(this.cast[k])).map(k => ({ key: k, p: this.cast[k], room: this._room(CAST[k].room), label: CAST[k].label, done: s.heard.includes(k), late: !s.heard.includes(k) && s.heard.length >= 2 })); }
  /** who goes where for the story, whatever their watch: [{ p, room, spot, act }] (act: the words for it are in js/talk.js). Nobody is sent anywhere before the evening or after the end */
  posts() {
    const st = this.s.stage; if (st === 'evening') { const b = this.bunk, a = this.D.sim?.where?.(b)?.activity || '', home = LIVE(b) && (a === 'looking for a mug' || (!/^sleep/.test(a) && !workDoing(a)));   // your bunkmate is off duty: still turning the cabin over, all evening
      return [...this.people().map(x => ({ p: x.p, room: x.room, spot: 'door', act: 'spending the evening' })), ...(home ? [{ p: b, room: 'quarters', spot: 'locker', act: 'looking for a mug' }] : [])]; }
    if (this._sent?.st === st && this._sent.out.every(x => LIVE(x.p))) return this._sent.out; const out = [], plan = this.D.sim?.plan, up = (this._sent?.out || []).map(x => x.p); this._sent = { st, out };   // chosen once a stage, and again when one of them dies: whoever came for the stage before stays on, then whoever is awake
    const put = (p, room, spot, act) => { if (LIVE(p) && p !== this.me && (!plan || plan[room]?.length) && !out.some(x => x.p === p)) out.push({ p, room, spot, act }); };
    const asleep = (p) => up.includes(p) ? -1 : /^sleep/.test(this.D.sim?.where?.(p)?.activity || '') ? 1 : 0, all = (keys, n, ...at) => this.people_.filter(p => LIVE(p) && p !== this.me && p !== this.boss && keys.includes(p.billet)).sort((a, b) => asleep(a) - asleep(b) || keys.indexOf(a.billet) - keys.indexOf(b.billet)).slice(0, n).forEach(p => put(p, ...at));
    if (st === 'trouble' || st === 'fix') { if (st === 'fix' && this.s.choice === 'bridge') put(this.captain, 'cargo', 'door', 'story_visit'); put(this.captain, 'bridge', 'captain_chair', 'story_bridge'); if (this.boss?.dept !== 'medical' || st === 'trouble') put(this.boss, this.D.meetRoom, 'door', 'story_boss'); }
    if (st === 'trouble' || st === 'fix') all(['xo'], 1, 'bridge', 'console', 'story_boss');   // the order came down through them
    if (st === 'trouble') { put(this.cast.power, 'engineering', 'console', 'story_power'); all(['ce'], 1, 'engineering', 'console', 'story_power'); all(['env'], 1, 'engineering', 'junction', 'story_air'); }
    if (st === 'fix') { if (this.cast.hold?.dept !== 'medical') put(this.cast.hold, 'cargo', 'door', 'story_look'); if (this.boss?.dept === 'medical') put(this.boss, 'sickbay', 'biobed', 'story_ward'); all(['cmo', 'doc', 'nurse', 'medtech'], 5, 'sickbay', 'biobed', 'story_ward'); all(['counsel'], 1, 'sickbay', 'door', 'story_ward'); all(['cos', 'cargo', 'guard'], 3, 'cargo', 'door', 'story_pods'); all(['tchief'], 1, 'transporter', 'console', 'story_beam'); all(['cook', 'galley'], 1, 'mess', 'stove', 'story_soup'); }
    if (st === 'close') { put(this.captain, 'sickbay', 'door', 'story_bedside'); put(this.cast.hold, 'sickbay', 'biobed', 'story_friend'); all(['cmo', 'doc', 'nurse'], 3, 'sickbay', 'biobed', 'story_ward'); all(['counsel'], 1, 'mess', 'table', 'story_guest'); all(['cook', 'galley'], 1, 'mess', 'stove', 'story_soup'); }
    return out.filter(x => LIVE(x.p));
  }
  _room(r) { const plan = this.D.sim?.plan; return !plan || plan[r]?.length ? r : 'mess'; }
  choicesFor(p) {
    const e = this.people().find(x => x.p === p); if (!e) return []; const C = CAST[e.key];
    if (!e.done) return this.s.heard.length >= 2 ? [] : [{ id: 'ask', icon: 'ask', label: C.label, desc: 'They know something', you: C.ask[0] }];
    return this.s.kind.includes(e.key) ? [] : [{ id: 'offer', icon: 'heart', label: C.kind, desc: C.offer[0], you: C.offer[0] }];
  }
  answer(p, id) {
    const e = this.people().find(x => x.p === p), D = this.D, s = this.s; if (!e) return { text: 'Hm?', gesture: 'head_tilt' }; const C = CAST[e.key];
    if (id === 'ask' && !e.done && s.heard.length < 2) { s.heard.push(e.key); this._mark(EP_POINTS.clue, `Asked ${p.short} what they knew`); D._bump(p, 0.05); return { text: C.ask[1], gesture: 'talk_emphasis' }; }
    if (id === 'offer' && e.done && !s.kind.includes(e.key)) { s.kind.push(e.key); this._mark(EP_POINTS.kind, `Was there for ${p.short}`); D._bump(p, 0.12); return { text: e.key === 'galley' && this.me.billet === 'cook' ? C.offer[1].replace('something from the galley', 'a hand in here') : C.offer[1], gesture: 'small_smile' }; }
    return { text: 'Hm?', gesture: 'head_tilt' };
  }

  /** what somebody says in passing about what is going on aboard. The card with the choice is yours alone: nobody talks as if they had seen it */
  talk(p) {
    const s = this.s, dark = s.choice === 'cut' || s.choice === 'other', at = ['close', 'done'].includes(s.stage) ? s.saved < SLEEPERS ? 'loss' : dark ? 'dark' : 'close' : s.stage === 'fix' && dark ? 'race' : s.stage, plain = { dark: 'close', race: 'fix' }[at];
    const own = (o) => (s.stage === 'fix' && s.saved < SLEEPERS && o?.fixLoss) || o?.[at] || o?.[plain], one = (l) => Array.isArray(l) ? l[this.people_.filter(x => x.billet === p.billet).indexOf(p) % l.length] : l, busy = ['trouble', 'fix'].includes(s.stage), w = this.D.sim?.where?.(p), doing = w?.activity || '';
    if (p === this.captain && !(p === this.boss && busy) && own(CAPTAIN)) return s.stage === 'fix' && s.choice === 'bridge' ? CAPTAIN.called : own(CAPTAIN); if (p === this.boss && s.stage !== 'work') return own(BOSS) || '';
    if (/^sleep/.test(doing) && !(this.D.sim?.where?.(p)?.transit && /^story_/.test(this.D.sim.overrideOf?.(p)?.activity || ''))) { const l = own(ASLEEP); if (l) return l[p.id % 2]; }
    if (p === this.cast.hold && s.stage === 'close' && (w?.transit || w?.room !== 'sickbay')) return ON_THE_WAY;
    if (s.stage === 'fix' && s.choice === 'quiet' && p === this.friend && this._friendKey !== 'hold') return FAVOUR; if (/^story_look/.test(doing) && !w?.transit) return LOOKING[s.n > 0 ? 1 : 0];
    if (at !== 'loss') for (const k of ['power', 'galley']) if (p === this.cast[k] && own(KNOWS[k])) return (at === 'close' && s.stage === 'done' && KNOWS[k].done) || own(KNOWS[k]);
    const mine = (p === this.cast.hold && !(busy && /^story_ward/.test(doing)) && own(HOLD)) || (p === this.bunk && own(BUNK)) || ((!busy || ANYWHERE.includes(p.billet) || /^story_/.test(doing) || workDoing(doing)) && !(s.stage === 'fix' && s.saved < SLEEPERS && ['cmo', 'doc', 'nurse', 'medtech'].includes(p.billet)) && !(this.direct && busy && p.billet === 'xo') && own(OWN[p.billet])); if (mine) return one(mine);
    return some(p, s.stage, TALK[at]);
  }

  /** true while somebody woken in the middle of it has words of their own (ASLEEP) */
  get roused() { const s = this.s; return ['trouble', 'fix'].includes(s.stage) || (['close', 'done'].includes(s.stage) && s.saved === SLEEPERS); }

  /** how whoever knew somebody on the Marigold is doing; '' for everybody else, and before they have told you */
  feel(p) { const s = this.s; if (p !== this.cast.hold || (s.stage === 'evening' && !s.heard.includes('hold'))) return ''; return HOLD_FEEL[['close', 'done'].includes(s.stage) ? s.saved < SLEEPERS ? 'loss' : 'close' : s.stage] || ''; }

  /** they have promised you something: you listened to them, or looked for their mug */
  owes(p) { const s = this.s; return s.kind.some(k => this.cast[k] === p) || (s.mug && p === this.bunk); }

  // ---- scenes
  card() {
    const s = this.s, me = this.me, boss = this.boss?.short || 'your boss', B = this.bunk, c = (id, label, sub) => ({ id, label, sub }), first = s.fresh && !this.D.file?.record?.some(r => /jobs done/.test(r.text));
    if (s.card === 'open') return { title: this.title, text: [first ? 'Your first day aboard. You are still looking for your left boot.' : 'Morning. You are looking for your left boot.', `Your bunkmate, ${B.short}, has turned out both lockers and is now looking under your pillow.`, '“My mug. Blue, with a chip in it. It was on the shelf last night. Mugs do not walk.”'], head: 'You are due on shift',
      actions: [c('look', 'Help them look', 'You can spare a minute.'), c('go', 'Go to work', 'It will turn up.')] };
    if (s.card === 'tag') return { title: 'Borrowed', text: [`${this.lent[0]}, and one is missing. In its place hangs a small paper tag, cut very straight. The handwriting is neat and old-fashioned.`, '“Borrowed. Will return.”', 'The lights dip, just for a moment, and come back.'], head: 'What do you do with the tag?',
      actions: [c('keep', 'Keep it', 'It may prove something later.'), c('show', `Show ${boss}`, 'They should know about it.')] };
    if (s.card === 'inside') return { title: 'Inside the container', text: ['The door opens without a sound. Somebody has oiled the hinges. With cooking oil, by the smell.', `Eleven sleep pods from the USF Marigold are stacked to the ceiling, a face behind every window, all breathing. The ${this.lent[1]} you were missing holds a cable in place. A ladle feeds coolant from one pipe to the next, drop by drop. And in front of them stands a small round robot, holding a blue mug.`, '“Good evening. I am Button. I am the caretaker. I am sorry about the power. I took as little as I could. They were getting cold.”', 'It holds out the mug. “This one I did not need after all. It is only a nice mug.”'], head: '', actions: [c('on', 'Take the mug', 'And think, quickly.')] };
    if (s.card === 'choice') { const f = this.friend; return { title: 'The order was to cut the power', text: ['The big red handle is right beside you. Life support can wait a few minutes more. The pods have a battery, but it is as old as they are.', 'Nobody above you knows there are people in here. Only you do.'], head: 'What do you do?',
      actions: [c('cut', 'Pull the handle', 'You were given an order. Then it is a race.'), ...(this.direct ? [c('tell', `Call ${boss}`, this.captain?.billet === 'co' ? 'Tell the captain what you see.' : 'Tell them what you see.')] : [c('tell', `Call ${boss}`, 'If they believe you, it goes up the chain. That can take a while.'), c('bridge', 'Call the captain yourself', `Quick and sure. ${boss} will not forget it.`)]), ...(f ? [c('quiet', `Ask ${f.short} for a favour`, 'Get power from somewhere else, and do not say where.')] : [])] }; }
    if (s.card === 'result') return { title: { cut: 'You pull the handle', tell: `You call ${boss}`, bridge: 'You call the bridge', quiet: 'A quiet favour', other: 'Someone else got there first' }[s.choice], text: this._result(), head: '', actions: [c('on', 'Get to work', 'Eleven people have to reach sickbay.')] };
    if (s.card === 'wake') return { title: 'In the galley', text: ['She sits there in a borrowed blanket, both hands round a bowl of soup. She looks at the lights, at the hair, at you.', '“Excuse me. Nobody will tell me. What year is it?”'], head: 'You say',
      actions: [c('truth', 'Tell her: thirty-one years', 'She asked. She should know.'), c('gentle', 'Ask what she remembers', 'Let her get there by herself.'), c('sit', 'Sit down with her first', 'Some answers can wait a minute.')] };
    if (s.card === 'end') return { title: 'Lost Property', text: this._end(), head: '', actions: [c('bed', 'Turn in', 'See how the day went.'), c('stay', 'Stay up a while', 'The evening is yours.')] };
    return null;
  }
  _result() {
    const s = this.s, boss = this.boss?.short || 'Your boss', f = this.friend, cap = this.captain?.short || 'The captain';
    if (s.choice === 'cut') return ['The hum stops. All over the ship the lights come up bright and steady.', 'Button looks at its hands. “Oh,” it says. “I see. Please hurry, then.” And it goes dark, still standing at its post.', `${boss}, on your badge: “Good work, that did it.” You tell them who is in here. It is quiet for about one breath. “People,” they say. “Then run.”`, 'The pods are on battery now. If you are late, not all of them will live.'];
    if (s.choice === 'other') return [`${s.late ? 'You did not get there in time' : 'You handed it back'}, so ${boss} sent somebody else. They pulled the handle, as ordered. Then they looked inside.`, 'Eleven people from the USF Marigold, asleep in pods, with the power gone. A small robot stands in front of them, dark. It was holding a blue mug. Somebody brings the mug to you.', 'The pods are on battery now. If you are late, not all of them will live.'];
    if (s.choice === 'bridge') return [`“This is the ${this.captain?.billet === 'co' ? 'captain' : 'bridge'}. Who is this?” You say your name. You say: eleven people. It is quiet for about one breath.`, `“Leave that power on. We will turn off something else. All sections, this is ${cap}. We have survivors.”`, `A moment later ${boss} is on your badge. “I heard it from the bridge,” they say. “I would have liked to hear it from you.”`];
    if (s.choice === 'quiet') return [`${f?.short || 'Your friend'} ${CAST[this._friendKey]?.favour || CAST.power.favour}`, 'You report that the drain is dealt with. It is nearly true. Then you report that you have found eleven people, which is completely true.', s.found ? 'It does not last. Somebody compares the logs, and your name is on the wrong line.' : 'Nobody ever asks where the power came from.'];
    if (this.direct) return [`“Say that again,” says ${cap}. You do${s.proof ? ', and you read out the tag' : ''}. It is quiet for about one breath.`, `“Leave that power on. All sections, this is ${this.captain?.billet === 'co' ? 'the captain' : cap}. We have survivors. We will turn off something else.”`, 'One deck goes cold and dark for an hour. Nobody complains when they hear why.'];
    return s.fast ? [`“Say that again,” says ${boss}. You do${s.proof ? ', and you read out the tag' : ''}. “Do not touch that handle. I am calling this in now.”`, 'It goes up the chain in under a minute, and an answer comes back down: leave it on. We will turn off something else.', 'One deck goes cold and dark for an hour. Nobody complains when they hear why.']
      : [`“People?” says ${boss}. “In a box?” They want to believe you. They ask you twice more. Then they call it in.`, 'It takes a long time to go up the chain, and a long time for the answer to come down. Leave it on. By then one deck is cold and dark, and the pods have had a bad few minutes.', 'The pods are weak now. If you are late, not all of them will live.'];
  }
  _end() {
    const s = { ...this.s, fresh: this.s.fresh && (this.s.boss == null || this.s.boss === this.boss?.id) }, last = s.faked ? `Somebody signed for work that was not done tonight. I think you know who. ${COUNT(s.saved)} is not eleven.` : s.choice === 'bridge' ? 'Next time, call me first. But you were right, and I will say so.' : s.choice === 'quiet' && s.found ? 'That cable goes in the log tonight, in your own handwriting. But you did well by those people.' : s.choice === 'quiet' && s.saved === SLEEPERS ? 'I do not know where that power came from, and tonight I am not going to ask.' : s.saved < SLEEPERS ? 'You did what you could with the time there was. Sleep, if you can.' : s.choice === 'cut' ? `${s.fresh ? 'And' : 'Today'} I had it wrong${s.fresh ? ' tonight' : ''}. You did what I told you. I should have told you to look first.` : s.choice === 'other' ? 'I sent somebody to pull that handle, and nobody looked first. That is on me, not on you.' : s.fresh ? 'I will not get it wrong again.' : 'That was good work today.', me = this.me, boss = this.boss?.short || 'Your boss', robot = s.choice !== 'cut' && s.choice !== 'other';
    return [s.saved === SLEEPERS ? 'Eleven people went to sleep on the Marigold. Eleven people woke up here.' : `Eleven people went to sleep on the Marigold. ${COUNT(s.saved)} woke up here.`, ...(s.said ? [{ truth: 'You told her: thirty-one years. She looked into her soup for a long time. “Then I am very late for work,” she said.', gentle: 'She remembered a cold room, and a small voice saying good night to each of them by name.', sit: 'You sat with her until the soup was gone. Then you told her. She held on to your sleeve for a while, and nodded.' }[s.said]] : []),
      ...(s.heard.includes('hold') && LIVE(this.cast.hold) ? [`${this.cast.hold.short} is still in sickbay, next to an old friend. ${s.saved === SLEEPERS ? 'They have been talking for hours, and most of it is about bread.' : 'Neither of them says much.'}`] : []),
      robot ? `Late that evening Button rolls across the galley, hangs the ladle back on its hook and straightens it. It lays your ${this.lent[1]} in front of you, polished, and takes down its own tag. “Returned,” it says.` : 'Button still stands in the cargo bay, in the dark. Somebody has hung a paper tag on it. “Borrowed. Will return.”',
      `${boss} finds you before you turn in. ${s.fresh ? `“${me.family}. ${me.given} ${me.family}. I had it wrong this morning.` : `“${me.given},” they say. They have never used your first name before. “`}${s.fresh ? ' ' : ''}${last}”`,
      `You put the blue mug back on the shelf. In the morning ${this.bunk.short} will say it was there all along.`,
      'One more thing. The shipping label on the container is not thirty-one years old. It is two months old. Somebody found those people before you did, and sent them your way.'];
  }
  choose(id) {
    const s = this.s, D = this.D, v = this.card(), b = this.boss; if (!v || !v.actions.some(a => a.id === id)) return false; const was = s.card; s.card = null;
    if (was === 'open' && id === 'look') { s.mug = true; D._bump(this.bunk, 0.1); this._mark(EP_POINTS.kind, `Helped ${this.bunk.short} look for a mug`); }
    else if (was === 'tag') { D.emit({ type: 'career', what: 'evening' }); if (id === 'keep') s.proof = true; else if (b) { D._bump(b, 0.04); this._mark(EP_POINTS.clue, 'Reported the tag'); D._tell('note', 'Another one? That is the ninth thing to go missing today. Thank you for telling me. Keep your eyes open.'); } }
    else if (was === 'inside') s.card = 'choice';
    else if (was === 'choice') {
      s.choice = id; s.card = 'result'; D.storyDone(); if (b) D._bump(b, { cut: 0.04, tell: 0.03, bridge: -0.1, quiet: 0 }[id]);
      if (id === 'tell') s.fast = (b ? D.trust(b) : 0.5) + s.heard.length * 0.06 + (s.proof ? 0.1 : 0) >= 0.6; else s.fast = id !== 'cut';
      s.slow = id === 'tell' && !s.fast && !this.direct; if (id === 'quiet') s.found = hash01('cable', D.seed, D.file?.crewSeed || 1) < 0.4;
      this._mark(EP_POINTS[id], { cut: 'Followed the order', tell: 'Told your boss what you saw', bridge: 'Told the captain in time', quiet: 'Kept the pods alive' }[id]);
      this._go('fix'); D.wait = 4;
    }
    else if (was === 'result') { if (s.found && !D.did.some(d => d.label === 'An unlogged power cable')) { this._mark(EP_POINTS.found, 'An unlogged power cable', 'caught'); if (b) D._bump(b, -0.12); } }
    else if (was === 'wake') { s.said = id; s.card = 'end'; }
    else if (was === 'end') { this._go('done'); }
    D.emit({ type: 'career', what: 'scene', was, id }); return true;
  }
  /** the last of the story is written into the file now, not at the end of the day: whoever comes aboard after a death tonight is not told it again */
  _told() { const l = this.D.file?.story?.done; if (!l) return; const m = this.memory(), i = l.findIndex(d => d.id === this.id); if (i < 0) l.push(m); else l[i] = m; }
  /** for the file: it happened, and how */
  memory() { return memoryOf(this.s, LIVE(this.cast.hold) ? this.cast.hold.id : null, this.D.file?.day || 1); }
  get note() { const s = this.s; return `Lost Property: ${s.saved} of ${SLEEPERS} sleepers live. ${{ cut: 'You followed the order.', tell: 'You told your boss.', bridge: 'You called the captain.', quiet: 'You kept it quiet.', other: s.late ? 'You were too late to choose.' : 'You handed the order back.' }[s.choice] || ''}`; }
}
const memoryOf = (s, hold, day) => ({ id: s.id, choice: s.choice, saved: s.saved, button: s.choice !== 'cut' && s.choice !== 'other', found: s.found, faked: s.faked, hold, fresh: !!s.fresh, late: !!s.late, boss: s.boss, day });
/** the same for a story that ended while you lay in sickbay (js/career.js wakeInSickbay): s is its saved state */
export function tellFile(file, s) { const l = file.story?.done; if (l && !l.some(d => d.id === s.id)) l.push(memoryOf(s, file.gone?.includes(s.cast?.hold) ? null : s.cast?.hold ?? null, file.day)); }
export const makeEpisode = (id, D, state = null) => id === 'lost_property' ? new LostProperty(D, state) : null;
export const cleanStory = (o) => ({ done: (Array.isArray(o?.done) ? o.done : []).filter(d => d && EPISODES.includes(d.id)).slice(0, 20).map(d => ({ id: d.id, choice: CHOICES.includes(d.choice) ? d.choice : null, saved: int(d.saved, 0, SLEEPERS, SLEEPERS), button: !!d.button, found: !!d.found, faked: !!d.faked, hold: Number.isInteger(d.hold) ? d.hold : null, ...(typeof d.fresh === 'boolean' && { fresh: d.fresh }), ...(typeof d.late === 'boolean' && { late: d.late }), ...(Number.isInteger(d.boss) && { boss: d.boss }), day: int(d.day, 1, 99999, 1) })) });
