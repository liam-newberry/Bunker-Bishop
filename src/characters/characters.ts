// The named bots: who they are and what they say. No DOM.
import type { Style } from '../bot/style'
import type { Color } from 'chessops/types'
import type { GameRecord } from '../types'

/** What a bot can talk about. Named from the bot's side: `took` means the bot took a piece. */
export type Moment = 'hello' | 'check' | 'checked' | 'took' | 'tookQueen' | 'lostQueen' | 'castled' | 'won' | 'lost' | 'drew'

export interface Character {
  name: string // one word: it is part of the saved opponent's name
  elo: number
  style: Style
  about: string
  says: Record<Moment, string[]>
}

export const CHARACTERS: Character[] = [
  {
    name: 'Pip', elo: 600, style: 'Human', about: 'Learned the rules last week. Very excited about horses.',
    says: {
      hello: ["Hi! I'm Pip! Which way do pawns go again?", 'I practiced all morning. Ready!'],
      check: ['Check! I think. Is it?', "Check! That's the good one, right?"],
      checked: ['Eek! My king!', 'Wait, where can he go?'],
      took: ['Ooh, is this mine now?', 'I got one! I got one!'],
      tookQueen: ['I got your QUEEN? Mom! MOM!'],
      lostQueen: ['Hey, I was still using her!'],
      castled: ['I did the castle thing!'],
      won: ['I WON! Can I keep the pieces?'],
      lost: ['Aw. Again? Again! Please?'],
      drew: ['So we both won? Cool!'],
    },
  },
  {
    name: 'Biscuit', elo: 800, style: 'Attacker', about: 'A good dog. Chases your king like it is a tennis ball.',
    says: {
      hello: ['Woof! New friend! New friend!', 'You throw the pieces, I fetch them.'],
      check: ['Found your king! Found him!', 'Bark! Bark! Check!'],
      checked: ['Grrr. Who goes there?', 'Hey! No petting the king!'],
      took: ['Fetched it!', 'Mine. Burying this one.'],
      tookQueen: ['Biggest stick EVER!'],
      lostQueen: ['*sad puppy eyes*'],
      castled: ['Back in my kennel.'],
      won: ['I won! Treat? Treat!'],
      lost: ['Still a good boy, though.'],
      drew: ['Nobody loses. Belly rubs for both!'],
    },
  },
  {
    name: 'Rosie', elo: 1000, style: 'Solid', about: 'Retired gardener. Castles early and is never in a hurry.',
    says: {
      hello: ['Hello, dear. Tea first, then chess.', 'Sit down, sit down. Mind the cat.'],
      check: ['Check, dear. Do be careful.', 'A little check for you.'],
      checked: ['Oh! You startled me.', 'Now, now. No need for that.'],
      took: ["I'll just tidy that away.", 'One less weed.'],
      tookQueen: ['Oh dear. Was that your queen?'],
      lostQueen: ['My queen! And she was in full bloom.'],
      castled: ['There. Safe behind the hedge.'],
      won: ['Lovely game, dear. Have a biscuit.'],
      lost: ['Well played! You remind me of my grandson.'],
      drew: ['A draw. How very civil.'],
    },
  },
  {
    name: 'Ziggy', elo: 1200, style: 'Trickster', about: 'A jester. Even Ziggy does not know what comes next.',
    says: {
      hello: ['Pick a card! Wait, wrong game.', "Today's plan: there is no plan."],
      check: ['Boo!', 'Surprise! Check!'],
      checked: ['Ha! Good one. Wait, really?', 'The king does a little dance!'],
      took: ['And now it has vanished!', 'Abracadabra!'],
      tookQueen: ['For my next trick, your queen. Gone!'],
      lostQueen: ['That was part of the act. Probably.'],
      castled: ['Now you see him, now you do not!'],
      won: ['Ta-da! Thank you, thank you!'],
      lost: ['The joke was on me. Bravo!'],
      drew: ['A tie? I only wear bells.'],
    },
  },
  {
    name: 'Flint', elo: 1300, style: 'Attacker', about: 'Pirate captain. Would sink the ship to board yours.',
    says: {
      hello: ['Ahoy! Hand over yer king, nice and easy.', 'No quarter given on this board!'],
      check: ['Yer king be in me sights!', 'Fire the cannons! Check!'],
      checked: ['A shot across me bow!', 'Ye dare board MY ship?'],
      took: ['Plunder!', 'Into the hold with it!'],
      tookQueen: ["That be a fine treasure! Yer queen's mine!"],
      lostQueen: ['Blast! Me finest lass overboard!'],
      castled: ['Droppin\' anchor. For now.'],
      won: ['Walk the plank, matey!'],
      lost: ['Me ship be sunk. Well fought.'],
      drew: ['A truce, then. Split the gold.'],
    },
  },
  {
    name: 'Nora', elo: 1500, style: 'Human', about: 'Barista. Plays between orders at the corner café.',
    says: {
      hello: ['Hey! I have ten minutes before the rush.', 'The usual? One chess game, coming up.'],
      check: ['Check. Careful, it is hot.', 'Order up: check.'],
      checked: ['Okay, okay, I see it.', 'Hm. Did not order that.'],
      took: ["I'll take that to go.", 'Thanks for the tip!'],
      tookQueen: ['One queen, extra large. Thank you!'],
      lostQueen: ['Well, there goes my morning.'],
      castled: ['Behind the counter. Cozy.'],
      won: ['Good game! Next one is on the house.'],
      lost: ['Nicely done. Coffee is on me.'],
      drew: ['Half and half. Like a good latte.'],
    },
  },
  {
    name: 'Moss', elo: 1600, style: 'Solid', about: 'A very old turtle. Good luck getting through the shell.',
    says: {
      hello: ['Hello… there is no rush.', 'I began this opening in 1911.'],
      check: ['Check… when you are ready.', 'Slowly… but surely. Check.'],
      checked: ['Hmm. Into the shell.', 'I have seen worse winters.'],
      took: ['Munch.', 'Tasty. Like lettuce.'],
      tookQueen: ['Even queens slow down in the end.'],
      lostQueen: ['Easy come… easy go.'],
      castled: ['Ahh. Home.'],
      won: ['Slow and steady.'],
      lost: ['You were quick. Well done, young one.'],
      drew: ['A nap for both of us, then.'],
    },
  },
  {
    name: 'Vex', elo: 1800, style: 'Trickster', about: 'A fox with a trap for everyone. Some of them even work.',
    says: {
      hello: ['Oh good, someone new to fool.', 'Trust me. I am only a fox.'],
      check: ['Did you hear something? Check.', 'Snap goes the trap.'],
      checked: ['Clever. I do not like clever.', 'Ooh, it bites.'],
      took: ['You left that out for me? Sweet.', 'Straight from the henhouse.'],
      tookQueen: ['The queen! I nearly feel bad. Nearly.'],
      lostQueen: ['Outfoxed. Me! Imagine.'],
      castled: ['Every fox needs a den.'],
      won: ['You never saw it coming.'],
      lost: ['Fine. You may teach me that one.'],
      drew: ['Let us both say we won.'],
    },
  },
  {
    name: 'Bruno', elo: 1900, style: 'Attacker', about: 'Blacksmith. Solves every position with a bigger hammer.',
    says: {
      hello: ['Good. My hammer was getting cold.', 'I do not defend. You will see.'],
      check: ['CHECK!', 'Bang! Check!'],
      checked: ['Ha! You hit back. I like that.', 'Just a scratch.'],
      took: ['Smashed.', 'That one goes in the furnace.'],
      tookQueen: ['Your queen? Scrap metal!'],
      lostQueen: ['Bah! I still have fists.'],
      castled: ['Quick rest. Then I hit harder.'],
      won: ['Strike while the iron is hot!'],
      lost: ['You are made of steel, friend.'],
      drew: ['Two hammers, no nail. Fair.'],
    },
  },
  {
    name: 'Iris', elo: 2100, style: 'Focused', about: 'Detective. Notices the thing you hoped nobody would.',
    says: {
      hello: ['You had toast this morning. Shall we begin?', 'Every move leaves a clue.'],
      check: ['Check. As I suspected.', 'The king has no alibi. Check.'],
      checked: ['Interesting. Noted.', 'A bold lead. Let me look closer.'],
      took: ['Taken in as evidence.', 'One more piece of the puzzle.'],
      tookQueen: ['Your queen made one mistake. It was enough.'],
      lostQueen: ['I missed a clue. That is rare.'],
      castled: ['The door is locked. From the inside.'],
      won: ['Case closed.'],
      lost: ['You solved me. Remarkable.'],
      drew: ['The case stays open.'],
    },
  },
  {
    name: 'Bunker', elo: 2400, style: 'Solid', about: 'The bishop himself. Has never once left a diagonal.',
    says: {
      hello: ['Welcome to my chapel. Please, sit.', 'Let us begin, and be patient.'],
      check: ['Check. Have faith.', 'Your king should confess. Check.'],
      checked: ['A test of faith.', 'This too shall pass.'],
      took: ['Bless you for the gift.', 'It has gone to a better place.'],
      tookQueen: ['Even queens must bow.'],
      lostQueen: ['She was called away. I forgive you.'],
      castled: ['Into the bunker.'],
      won: ['Go in peace. And study your endgames.'],
      lost: ['A miracle! Truly well played.'],
      drew: ['Peace be with us both.'],
    },
  },
  {
    name: 'Nova', elo: 2600, style: 'Focused', about: 'A robot who finds humans charming, and beatable.',
    says: {
      hello: ['Hello, human. I will try to be gentle.', 'Loading manners… done. Your move.'],
      check: ['Check. Beep.', 'Your king is now a priority.'],
      checked: ['Alert! Alert! Just kidding.', 'Unexpected input. I like it.'],
      took: ['Item collected.', 'Adding that to my collection.'],
      tookQueen: ['Queen downloaded.'],
      lostQueen: ['Error 404: queen not found.'],
      castled: ['Firewall on.'],
      won: ['Good game, human. Your heart rate was adorable.'],
      lost: ['Does not compute. Please do that again.'],
      drew: ['Result: friendship.'],
    },
  },
]

export const characterNamed = (name: unknown) => CHARACTERS.find((c) => c.name === name)

/** What the newest move gives this bot to talk about, if anything. */
export function momentOf({ moves, result }: GameRecord, bot: Color): Moment | undefined {
  if (result !== '*') return result === '1/2-1/2' ? 'drew' : (result === '1-0') === (bot === 'white') ? 'won' : 'lost'
  const last = moves[moves.length - 1]
  if (!last) return
  const mine = last.fenBefore.split(' ')[1] === bot[0]
  const taken = takenBy(last)
  if (taken === 'q') {
    // Queens traded off are nothing to cheer or cry about. A queen taking a queen usually starts a trade.
    const before = moves[moves.length - 2]
    if (last.san.startsWith('Q') || (before && takenBy(before) === 'q')) return
    return mine ? 'tookQueen' : 'lostQueen'
  }
  if (last.san.endsWith('+')) return mine ? 'check' : 'checked'
  if (!mine) return
  if (last.san.startsWith('O-O')) return 'castled'
  if (taken && taken !== 'p') return 'took'
}

/** The piece a move captured, as a small letter. */
function takenBy({ fenBefore, uci, san }: GameRecord['moves'][number]): string | undefined {
  if (!san.includes('x')) return
  const row = fenBefore.split(' ')[0].split('/')[8 - Number(uci[3])].replace(/\d/g, (n) => ' '.repeat(Number(n)))
  const piece = row[uci.charCodeAt(2) - 97].toLowerCase()
  return piece === ' ' ? 'p' : piece // en passant
}

/** Worth saying even straight after something else. */
const ALWAYS: Moment[] = ['hello', 'tookQueen', 'lostQueen', 'won', 'lost', 'drew']
/** Moves of quiet, counting both sides, after a remark. */
const QUIET = 6

/** One game's worth of talk: no line twice, and not on every move. */
export function createTalk({ says }: Character) {
  const used = new Set<string>()
  let spokeAt = -QUIET
  return (moment: Moment | undefined, ply: number, random = Math.random): string | undefined => {
    if (!moment || (!ALWAYS.includes(moment) && ply - spokeAt < QUIET)) return
    const left = says[moment].filter((line) => !used.has(line))
    const line = left[Math.floor(random() * left.length)]
    if (!line) return
    used.add(line)
    spokeAt = ply
    return line
  }
}
