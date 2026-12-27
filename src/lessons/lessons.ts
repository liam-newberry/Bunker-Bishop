// What the lessons teach. No DOM. Positions marked with an id are from Lichess puzzles;
// the rest are ours. Every one was checked with Stockfish.
import { castlingSide } from 'chessops/chess'
import { makeSanAndPlay, parseSan } from 'chessops/san'
import type { NormalMove } from 'chessops/types'
import { kingCastlesTo, makeSquare, makeUci } from 'chessops/util'
import { position } from '../coach/facts'

export interface Step {
  fen: string
  /** Your move, their reply, your move… It always ends on yours. */
  line: string
  /** Read before you move. */
  say: string
  /** Read once the line is played. */
  after: string
  /** The move is shown first, instead of being yours to find. */
  show?: true
  /** What to look at, such as "c5e6". */
  arrows?: string
  /** The Lichess puzzle it came from. */
  id?: string
}
/** `theme` is the kind of puzzle to practice it with. */
export interface Lesson { id: string; group: string; name: string; about: string; theme?: string; steps: Step[] }

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

/** For people who have never played. */
export const FIRST = 'pieces'

export const LESSONS: Lesson[] = [
  {
    id: FIRST, group: 'First moves', name: 'How the pieces move', about: 'Start here if you have never played.',
    steps: [
      { fen: '4k3/8/8/8/8/8/4P3/4K3 w - - 0 1', line: 'e4', show: true, arrows: 'e2e4', say: 'Click a piece, then the square it should go to. A pawn moves one square forward. The first time it moves, it may go two.', after: 'Pawns never move backward.' },
      { fen: '4k3/8/8/3n4/4P3/8/8/4K3 w - - 0 1', line: 'exd5', show: true, arrows: 'e4d5', say: 'A pawn takes differently: one square forward, but diagonally. You take a piece by landing on its square.', after: 'The knight is gone, and your pawn stands in its place.' },
      { fen: '4k3/8/8/p7/8/8/8/R3K3 w - - 0 1', line: 'Rxa5', show: true, arrows: 'a1a5', say: 'A rook moves in straight lines, as far as you like, until something is in the way.', after: 'It took the pawn, and had to stop there.' },
      { fen: '4k3/8/8/6n1/8/8/8/2B1K3 w - - 0 1', line: 'Bxg5', show: true, arrows: 'c1g5', say: 'A bishop moves diagonally, as far as you like. It always stays on squares of the same color.', after: 'That one crossed four squares in one move.' },
      { fen: '4k3/8/3r4/8/8/8/8/3QK3 w - - 0 1', line: 'Qxd6', show: true, arrows: 'd1d6', say: 'The queen can do both: straight lines and diagonals. She is your strongest piece.', after: 'Take good care of her.' },
      { fen: '4k3/8/8/8/8/5r2/5PPP/4K1N1 w - - 0 1', line: 'Nxf3', show: true, arrows: 'g1f3', say: 'A knight moves in an L: two squares straight, then one to the side. It is the only piece that jumps over others.', after: 'Your pawns were in the way, and it did not matter.' },
      { fen: '4k3/8/8/8/8/8/3r4/4K3 w - - 0 1', line: 'Kxd2', show: true, arrows: 'e1d2', say: 'The king moves one square, in any direction. He may never step onto a square where he could be taken.', after: 'Nothing guarded the rook, so the king could take it.' },
      { fen: '4k3/8/8/8/8/8/8/R3K3 w - - 0 1', line: 'Ra8+', show: true, arrows: 'a1a8 a8e8', say: 'Attacking the king is called check. The other side has to answer it at once.', after: 'Black must move the king, put something in between, or take the rook.' },
      { fen: '4k3/1R6/8/8/8/8/8/R3K3 w - - 0 1', line: 'Ra8#', say: 'If there is no answer to a check, it is checkmate and you win. One rook already keeps the king on the last row. Find the move that ends the game.', after: 'Checkmate. That is the goal of every game.' },
    ],
  },
  {
    id: 'opening', group: 'First moves', name: 'How to start a game', about: 'Center, pieces out, king safe.',
    steps: [
      { fen: START, line: 'e4', show: true, say: 'Move the king’s pawn two squares. In the center it takes up space, and lets your bishop and queen out.', after: 'The pawn on e4 also keeps enemy pieces off d5 and f5.' },
      { fen: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2', line: 'Nf3', show: true, arrows: 'f3e5', say: 'Now bring pieces out, knights and bishops first. Best of all is a move that also attacks something.', after: 'The knight is out, and Black has to look after the pawn on e5.' },
      { fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3', line: 'Bc4', show: true, arrows: 'c4f7', say: 'Next a bishop. From c4 it looks at f7, the weakest square near Black’s king: only the king guards it.', after: 'Two pieces are out, and nothing is left between your king and rook.' },
      { fen: 'r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4', line: 'O-O', show: true, say: 'Castle early. Move the king two squares toward the rook.', after: 'One move did two jobs: the king is safe behind pawns, and the rook is in play.' },
      { fen: 'rnb1kbnr/ppp1pppp/8/3q4/8/8/PPPP1PPP/RNBQKBNR w KQkq - 0 3', line: 'Nc3', say: 'Black’s queen came out very early. Bring out a piece that attacks it.', after: 'You developed a knight, and the queen has to spend another move running. That is why queens usually wait.' },
    ],
  },
  {
    id: 'four-move-mate', group: 'First moves', name: 'The four-move mate', about: 'Win with it once, then never lose to it.',
    steps: [
      { fen: 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4', line: 'Qxf7#', show: true, arrows: 'c4f7', say: 'The queen and bishop both aim at f7. Black attacked your queen and missed what it was up to.', after: 'The bishop protects the queen, so the king can’t take it. Checkmate.' },
      { fen: 'r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 3 3', line: 'g6 Qf3 Nf6', show: true, say: 'Now you are on the other side, and mate on f7 is threatened. First push the queen away with a pawn. Then block its view of f7.', after: 'The threat is gone, your knight is out, and White’s queen has wasted time.' },
      { fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5Q2/PPPP1PPP/RNB1K1NR b KQkq - 3 3', line: 'Nf6', say: 'This queen went to f3, with the same idea. Block its view of f7 with a knight.', after: 'The knight stands between the queen and f7. White’s queen is now in the way of its own knight.' },
      { fen: 'rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 2', line: 'Qh4#', say: 'White has pushed the f and g pawns, which opened a road to the king. Finish the game.', after: 'The fastest checkmate there is. Be careful with the pawns in front of your own king.' },
    ],
  },
  {
    id: 'special', group: 'First moves', name: 'Special moves', about: 'En passant, and castling on either side.', theme: 'enPassant',
    steps: [
      { id: 'eRjxn', fen: '8/8/7p/p5pP/P4k2/2K5/8/8 w - g6 0 2', line: 'hxg6 Ke5 g7', show: true, arrows: 'h5g6', say: 'Black’s pawn just jumped two squares, from g7 to g5, and landed right beside yours. You may take it as if it had moved only one. This is called en passant.', after: 'You land on g6, the square it jumped over. Now nobody can catch your pawn.' },
      { id: 'CNBVg', fen: '7k/7p/p7/Ppp5/8/8/5pK1/8 w - b6 0 2', line: 'axb6 f1=Q+ Kxf1', say: 'Black just played b7 to b5. Take it now or never: en passant only works on the very next move.', after: 'No black pawn can stop your pawn on b6 any more.' },
      { id: 'M64nh', fen: 'r3k1nr/pbp2ppp/1pn1p3/1B2B3/4P3/2N5/PPP2PPP/R2K3R b kq - 0 1', line: 'O-O-O+ Kc1 Nxe5', show: true, say: 'You can castle toward the queen’s side too. The king moves two squares, and the rook jumps to d8. Here that even gives check.', after: 'The knight on c6 was pinned to your king. Once the king had moved, it was free to take a bishop.' },
      { id: 'YYFFU', fen: 'r3rk2/p5Rp/1n6/3pB3/8/8/P5PP/4K2R w K - 1 2', line: 'O-O#', show: true, say: 'Remember that the rook moves as well. Look at the king on f8, and castle.', after: 'Castling is a king move, but the rook gave the checkmate.' },
      { id: 'mb6EY', fen: '2k4r/Bpp1bppp/8/4P3/8/8/PPP1QP1q/2KR4 w - - 0 2', line: 'Qg4+ f5 exf6#', say: 'Start with a check. Black can block it with a pawn, and you know what to do about that.', after: 'Checkmate. Taking en passant removes the blocker and opens the line again, and here the queen could take it too.' },
    ],
  },
  {
    id: 'loose', group: 'Tactics', name: 'Loose pieces', about: 'Take what nobody is guarding.', theme: 'hangingPiece',
    steps: [
      { id: '30K1m', fen: '8/5k2/6pp/8/5P2/2b3P1/1p5P/1N5K w - - 1 2', line: 'Nxc3 b1=Q+ Nxb1', show: true, arrows: 'b1c3', say: 'Every move, ask: is anything unguarded? Nothing protects the bishop on c3.', after: 'Black even got a new queen, but from c3 your knight still guarded b1.' },
      { id: 'xozjW', fen: '8/8/6p1/r6p/PP6/1k4K1/8/8 w - - 1 2', line: 'bxa5 Kb4 a6', say: 'Black’s rook walked next to a pawn.', after: 'You won a whole rook, and the pawn is now too far ahead to catch.' },
      { id: 'q1Ocj', fen: '8/8/2B5/bK6/P4k2/8/7p/8 w - - 1 2', line: 'Kxa5 h1=Q Bxh1', say: 'Can you take the bishop? Black threatens to make a queen, so check your own bishop’s long diagonal first.', after: 'Your bishop was watching h1 all along.' },
      { id: 'ZbBv8', fen: '2b5/2P5/1k6/5N2/6p1/4P1P1/3K4/8 b - - 0 1', line: 'Bxf5 c8=Q Bxc8', say: 'If your bishop leaves c8, White’s pawn moves in. Is taking the knight still safe?', after: 'Yes: from f5 the bishop still sees c8. Always look one move past the capture.' },
      { id: 'WkvTo', fen: '8/p4k2/2p5/2Pp4/1P6/P2r4/3B1K1R/8 b - - 0 1', line: 'Rxd2+ Ke1 Rxh2', say: 'One of White’s pieces is unguarded, and taking it leads to more.', after: 'The bishop was loose, and the check lined up the king with the rook behind it.' },
    ],
  },
  {
    id: 'fork', group: 'Tactics', name: 'Forks', about: 'One piece attacks two things at once.', theme: 'fork',
    steps: [
      { id: 'dsN87', fen: '8/8/4kp2/8/N7/1r4P1/6K1/8 w - - 1 2', line: 'Nc5+ Ke5 Nxb3', show: true, arrows: 'c5e6 c5b3', say: 'From c5 the knight attacks the king and the rook. The king has to move, so the rook is lost.', after: 'Knights are the best at this: they jump over everything and can’t be blocked.' },
      { id: 'pTKKn', fen: '8/8/5kpn/8/5KPP/8/5P2/8 w - - 1 2', line: 'g5+ Kg7 gxh6+', say: 'Pawns can fork too. Find a pawn move that hits the king and the knight.', after: 'The smallest piece makes the scariest fork.' },
      { id: 'Y0Efp', fen: '4r3/b7/P7/3B3k/1p2P3/1P1K4/8/8 w - - 1 2', line: 'Bf7+ Kg5 Bxe8', say: 'The king and rook are both on light squares, and so is your bishop.', after: 'A bishop forks along two diagonals at once.' },
      { id: 'inBUW', fen: '8/R4pkp/6pb/1p6/4P3/1P5P/P1P3P1/6K1 b - - 0 1', line: 'Be3+ Kf1 Bxa7', say: 'The rook on a7 looks far away, but your bishop can reach it with check.', after: 'Look at the whole length of a diagonal, in both directions.' },
      { id: 'AzAf3', fen: '8/6p1/7k/3q4/5R1P/6R1/7K/8 b - - 1 1', line: 'Qd2+ Rf2 Qxf2+', say: 'Queens fork in eight directions. Check the king and attack a rook in one move.', after: 'White tried to block with the rook, and lost it anyway.' },
    ],
  },
  {
    id: 'pin', group: 'Tactics', name: 'Pins', about: 'A piece that can’t move without losing more.', theme: 'pin',
    steps: [
      { id: 'cN2LZ', fen: '6k1/4p1b1/7p/8/5R2/6K1/8/8 b - - 1 1', line: 'Be5 Kf3 Bxf4', show: true, arrows: 'e5g3', say: 'From e5 the bishop attacks the rook, and White’s king is right behind it. The rook isn’t allowed to move away.', after: 'That is a pin. A rook is worth more than a bishop, so even a guarded one is worth taking.' },
      { id: 'wUs5p', fen: '3b4/8/4kp2/p1R3pp/3KP3/6P1/P6P/8 b - - 1 1', line: 'Bb6 Kc4 Bxc5', say: 'The king and rook share a diagonal again. Pin the rook.', after: 'It could not run, so you took it.' },
      { id: 'g6SbR', fen: '5b2/2k5/6pp/3pP3/3N1P2/6P1/8/6K1 b - - 1 1', line: 'Bc5 Kh2 Bxd4', say: 'This time the king is far behind the knight, but still on the same diagonal.', after: 'Distance doesn’t matter. An empty line does.' },
      { id: 'OgReI', fen: '8/1b1Q2pk/pp2p3/5r2/8/8/6RP/7K b - - 0 1', line: 'Rf1#', say: 'Your bishop on b7 already pins the rook on g2. So the rook can’t help its king. Use that.', after: 'The rook could have blocked on g1, if only it were free to move.' },
      { id: 'b92YH', fen: '7k/1pb3rp/2p5/2P2q2/1P6/6PP/5PK1/B3R3 w - - 0 2', line: 'Re8+ Qf8 Rxf8#', say: 'Your bishop on a1 pins the rook on g7 to the king. Attack where that rook would be needed.', after: 'The pinned rook could only watch.' },
    ],
  },
  {
    id: 'skewer', group: 'Tactics', name: 'Skewers', about: 'Chase the big piece, win the one behind it.', theme: 'skewer',
    steps: [
      { id: 'DyXHy', fen: '8/8/8/8/r3k3/7R/8/3K4 w - - 1 2', line: 'Rh4+ Kd5 Rxa4', show: true, arrows: 'h4a4', say: 'A skewer is a pin turned around. The king is in front and has to step aside, and the rook behind it falls.', after: 'King first, prize second.' },
      { id: 'w0GW4', fen: '8/8/6R1/6P1/7k/8/p6r/K7 w - - 0 2', line: 'Rh6+ Kxg5 Rxh2', say: 'Black’s king and rook are on the same file.', after: 'It cost you a pawn and won a rook.' },
      { id: 'manxs', fen: '8/8/8/b2k4/7R/2p5/2Kp4/8 w - - 1 2', line: 'Rh5+ Kd4 Rxa5', say: 'The bishop on a5 is unguarded, and the king stands on the same rank.', after: 'It works on ranks just as well as on files.' },
      { id: 'r5lMz', fen: '2kr4/2pb4/8/3P4/R3Pppr/8/7N/5NK1 w - - 1 2', line: 'Ra8+ Kb7 Rxd8', say: 'Black’s bishop attacks your rook. Get out of the way with a move that wins something.', after: 'When a piece is attacked, first look for a check.' },
      { id: 'YAank', fen: '8/8/7b/8/1p6/1P1k1p1P/5K2/6B1 b - - 1 1', line: 'Be3+ Kxf3 Bxg1', say: 'White’s bishop hides behind its king.', after: 'Your king on d3 protected the bishop, so White couldn’t just take it.' },
    ],
  },
  {
    id: 'discovered', group: 'Tactics', name: 'Discovered attacks', about: 'Step aside and let the piece behind you fire.', theme: 'discoveredAttack',
    steps: [
      { id: 'EJt7q', fen: '6k1/5r2/p2r1npp/2pB4/1pP5/8/PP4PP/3R2K1 w - - 0 2', line: 'Bxf7+ Kxf7 Rxd6', show: true, arrows: 'd1d6', say: 'Your bishop stands between your rook and Black’s. Move it with check, and there is no time to save the rook on d6.', after: 'One move made two threats. Black could only answer one.' },
      { id: 'dOjgB', fen: '6k1/5pb1/p2rp2p/1p4p1/2p5/P1PB4/1P3P2/3RK3 w - - 0 2', line: 'Bh7+ Kxh7 Rxd6', say: 'The same setup. This time the bishop gives itself up. Where can it give check?', after: 'A bishop for a rook: a good trade.' },
      { id: 'FvwrI', fen: '8/8/8/2k4K/1p2B3/1P1P3P/2r5/8 w - - 0 2', line: 'd4+ Kxd4 Bxc2', say: 'A pawn can open the line as well. Your bishop would love to see c2.', after: 'The pawn gave check as it stepped off the diagonal.' },
      { id: '6JzQ7', fen: '2n3k1/2P2pp1/4p2p/3r4/2Rb4/P5P1/5P1P/3R2K1 b - - 1 1', line: 'Bxf2+ Kxf2 Rxd1', say: 'The two rooks face each other, with your bishop in between.', after: 'Whenever two enemies face each other with one piece between them, look for this.' },
      { id: 'RPcu2', fen: '4r1k1/6pp/1pp2n2/p7/4N1P1/8/PP4P1/4R1K1 w - - 1 2', line: 'Nxf6+ gxf6 Rxe8+', say: 'Your knight blocks the e-file. Find its best way out.', after: 'You won a knight and a rook for one knight.' },
    ],
  },
  {
    id: 'guard', group: 'Tactics', name: 'Remove the guard', about: 'Take or lure away the piece that protects.', theme: 'capturingDefender',
    steps: [
      { id: 'IcWgV', fen: '8/p4pk1/1p4p1/4p3/3qn3/5BP1/PQ3PK1/8 w - - 1 2', line: 'Qxd4 exd4 Bxe4', show: true, arrows: 'd4e4', say: 'You attack the knight on e4, but Black’s queen guards it. So trade the guard off first.', after: 'After the trade, nobody was left to protect the knight.' },
      { id: 'DbnYx', fen: '8/6kp/2pq2p1/p3np2/P1BQp2P/2P3P1/1P3PK1/8 b - - 1 1', line: 'Qxd4 cxd4 Nxc4', say: 'Your knight attacks the bishop on c4. What guards it?', after: 'The same trick, from the other side of the board.' },
      { id: 'jO7f8', fen: '8/1k6/2p5/1p1b2p1/7r/P2K3p/1P5R/4B3 w - - 1 2', line: 'Bxh4 gxh4 Rxh3', say: 'Black’s pawn on h3 is held by the rook on h4.', after: 'You won a rook for a bishop, and the pawn as well.' },
      { id: 'cZjMw', fen: '8/3r4/8/2p1kp2/1pP2R2/1P1PK3/1P6/8 b - - 1 1', line: 'Rxd3+ Kxd3 Kxf4', say: 'Your king attacks the rook on f4, and White’s king guards it. Drag that king away.', after: 'The guard was forced to take, and left its post. You came out a pawn ahead.' },
      { id: 'wcYEB', fen: '6k1/8/4PRK1/6P1/6P1/8/1b2r3/8 b - - 0 1', line: 'Bxf6 gxf6 Rxe6', say: 'White’s pawn on e6 is close to becoming a queen. What is holding it up?', after: 'The rook was its only guard. Now the danger is gone.' },
    ],
  },
  {
    id: 'trapped', group: 'Tactics', name: 'Trapped pieces', about: 'Attack a piece that has nowhere to go.', theme: 'trappedPiece',
    steps: [
      { id: '5C2Ku', fen: '3B4/1p3kpp/p1p3b1/3p4/1P1P1PP1/2P2K2/1P6/8 w - - 1 2', line: 'f5 Bxf5 gxf5', show: true, arrows: 'f5g6', say: 'The bishop on g6 is hemmed in by its own king and pawn, and your g-pawn covers the way out. Now attack it.', after: 'It took a pawn on its way out, but a bishop for a pawn is a great deal.' },
      { id: 'E4ZE0', fen: '8/7p/6p1/4BkP1/5P1n/8/5K2/8 w - - 1 2', line: 'Kg3 Ke4 Kxh4', say: 'A knight at the edge has few moves. Which of your pieces can attack it and cover its way out?', after: 'From the edge, a knight reaches four squares at most. Your king covered two, and Black’s own pieces were on the others.' },
      { id: 'lQf4U', fen: '8/p7/7k/1pp5/6K1/6P1/P5Bn/8 w - - 0 2', line: 'Kh3 Kg7 Kxh2', say: 'The knight on h2 just took something, with check. Step away so that it can’t get out.', after: 'Your king and bishop covered all three of its exits.' },
      { id: 'GvKfM', fen: '8/8/4p3/2p1p2p/2PbK3/2kB2P1/4P3/8 w - - 1 2', line: 'e3 Kb2 exd4', say: 'The bishop on d4 looks strong in the middle. But count its ways out.', after: 'Its own pawns and king were the walls, and your pawn shut the last door.' },
      { id: 'VhNQp', fen: '5rk1/p4ppp/6n1/4n3/1Q6/P3P3/5PBq/5KR1 w - - 0 2', line: 'Rh1 Qxh1+ Bxh1', say: 'The queen on h2 went pawn hunting, deep in your camp. How do you attack it so that it can’t run?', after: 'Even a queen can be trapped. She got a rook for herself, and that was all.' },
    ],
  },
  {
    id: 'deflection', group: 'Tactics', name: 'Lure it away', about: 'Give a guard something it can’t refuse.', theme: 'deflection',
    steps: [
      { id: 'vqbXG', fen: '8/8/8/4pk2/6r1/4RKP1/8/8 w - - 1 2', line: 'Rxe5+ Kxe5 Kxg4', show: true, arrows: 'f5g4', say: 'Black’s king guards the rook on g4. Give the king something else to do: a check it answers by taking.', after: 'The king took, and left the rook alone.' },
      { id: 'cf8yo', fen: '8/8/8/4p3/3b4/1kpK4/2R5/8 b - - 1 1', line: 'e4+ Kxe4 Kxc2', say: 'Your king attacks the rook on c2, but White’s king guards it. A pawn can call that king away.', after: 'One pawn for a whole rook.' },
      { id: 'xYoVh', fen: '3n4/4k1p1/4b1Bp/4B2P/3KP3/6P1/8/8 b - - 1 1', line: 'Nc6+ Ke3 Nxe5', say: 'Only the king guards the bishop on e5. Chase it off with check.', after: 'The check attacked the bishop too, so there was no time to save it.' },
      { id: 'twued', fen: '1bk5/8/1p6/5R2/1P4Pp/5P2/7r/6K1 w - - 0 2', line: 'Rf8+ Kd7 Rxb8', say: 'Your king attacks the rook on h2, but a bishop far away guards it. Go after that bishop.', after: 'You won the guard, and now the rook is loose as well.' },
      { id: '8wxQR', fen: '3Q1bk1/5pn1/6p1/8/p1r1N1PK/7P/1r6/8 w - - 1 2', line: 'Nf6+ Kh8 Qxf8#', say: 'Your queen attacks the bishop on f8, and only the king guards it. Push the king into the corner.', after: 'From h8 the king could no longer reach your queen.' },
    ],
  },
  {
    id: 'intermezzo', group: 'Tactics', name: 'In-between moves', about: 'Before you take back, look for something better.', theme: 'intermezzo',
    steps: [
      { id: 'nFGYy', fen: '6k1/5pp1/R3p3/8/B4P1p/2P5/2b1K1PP/r7 w - - 0 2', line: 'Ra8+ Kh7 Bxc2+', show: true, arrows: 'a1a6', say: 'Black just took something on c2. If your bishop takes back at once, you lose the rook on a6. So move the rook first, with check.', after: 'The check saved your rook, and the bishop on c2 was still there to take.' },
      { id: 'DTUvP', fen: '1n4k1/2b1nppp/r3p3/2PpP3/3P4/5N2/5PPP/RR4K1 w - - 0 2', line: 'Rxb8+ Bxb8 Rxa6', say: 'You can take the rook on a6, but then the knight on b8 takes back. Deal with that knight first.', after: 'With the knight gone, nobody could take back on a6.' },
      { id: '20c3r', fen: '6k1/8/3p2p1/3b1pPp/8/4qB2/7P/6BK w - - 0 2', line: 'Bxd5+ Kf8 Bxe3', say: 'You can take the queen on e3. But then Black takes your other bishop, with check. Can you have both?', after: 'Taking with check first won a whole extra bishop.' },
      { id: 'eVESW', fen: 'r3k2r/ppp2ppp/2n5/4P3/3q4/5B2/P2B2PP/Q3K2R w Kkq - 0 2', line: 'Bxc6+ bxc6 Qxd4', say: 'The queen on d4 can be taken, but the knight on c6 would take back.', after: 'The same idea again: first remove the piece that takes back, and do it with check.' },
      { id: '88lER', fen: 'r4rk1/ppp2p1p/3p1p2/8/2qB4/2P5/P1P4P/2KR4 w - - 0 2', line: 'Rg1+ Kh8 Bxf6#', say: 'You could take on f6 right away. A check first makes that much stronger.', after: 'The same capture, one move later, was checkmate.' },
    ],
  },
  {
    id: 'double-check', group: 'Tactics', name: 'Double check', about: 'Two checks at once, so the king has to move.', theme: 'doubleCheck',
    steps: [
      { id: 'JzpT1', fen: '5rk1/p1r2p1p/5p2/2bNpb2/8/1B2P1P1/PP3P1P/2KR3R b - - 1 1', line: 'Bxe3#', show: true, arrows: 'c7c1 e3c1', say: 'When your bishop leaves the c-file, the rook behind it gives check. Here the bishop gives check as well. Nothing can stop two checks at once, so the king has to move.', after: 'And it had nowhere to go. White could take either piece, but not both.' },
      { id: 'ATfMo', fen: '1k1q3r/pp4pp/3R1n2/4B3/2r1P3/8/PPP2PPP/2K4R w - - 0 2', line: 'Rxd8#', say: 'Your rook stands between your bishop and Black’s king. Where should it go?', after: 'The rook on h8 could take yours, but the bishop would still be giving check.' },
      { id: 'APOq7', fen: '2k4r/1pp1b3/p1n5/5Rp1/4p1B1/2P1B1r1/PKP5/4R3 w - - 0 2', line: 'Rf8#', say: 'The same idea on another diagonal. Black has two pieces watching f8. Does that matter?', after: 'No. Taking the rook doesn’t stop the bishop’s check.' },
      { id: 'HvBim', fen: '4R3/1b5k/p5pp/8/2P5/P4r1P/1PQ2b2/3R3K b - - 0 1', line: 'Rxh3#', say: 'Look down the long diagonal from b7. What is standing in the way?', after: 'When your own piece is the only thing in the way, moving it comes with a free attack.' },
      { id: '8FRvH', fen: '5k2/p2r2pp/1p2b1q1/8/3ppB2/7P/PP4P1/5R1K w - - 0 2', line: 'Bd6+ Kg8 Rf8#', say: 'Your rook and Black’s king are on the same file, with your bishop in between.', after: 'The rook on d7 wanted to take your bishop, but the other check wouldn’t allow it.' },
    ],
  },
  {
    id: 'attraction', group: 'Tactics', name: 'Drag the king', about: 'No fork or mate yet? Put the king where you need it.', theme: 'attraction',
    steps: [
      { id: '8rtlX', fen: '8/8/p7/6kp/4q1n1/8/6Q1/5R1K b - - 1 1', line: 'Qxg2+ Kxg2 Ne3+ Kg1 Nxf1', show: true, arrows: 'e3g2 e3f1', say: 'From e3 your knight would hit f1 and g2. So trade queens first: the king has to take, and lands on g2.', after: 'You made the fork yourself, by choosing where the king goes.' },
      { id: 'YeRyB', fen: '4r3/5pk1/p2R1p1p/8/P7/2b4B/5PPP/4rRK1 b - - 0 1', line: 'Rxf1+ Kxf1 Re1#', say: 'You have two rooks on the e-file, and a bishop that looks at e1. Bring the king closer.', after: 'On f1 the king was just where your second rook wanted it.' },
      { id: 'aIgi9', fen: '3r3k/6p1/5p1p/Q3p3/P3P3/2P5/5PPP/3q2RK b - - 1 1', line: 'Qxg1+ Kxg1 Rd1#', say: 'The rook on g1 is all that guards the back rank.', after: 'The king had to take, and stepped right into a back rank mate.' },
      { id: 'jwlR6', fen: '6k1/5pP1/p3q2p/8/1p2B1RP/2p3PK/8/8 w - - 1 2', line: 'Bh7+ Kxh7 g8=Q#', say: 'Your pawn is one step from the end, but Black’s king is in the way.', after: 'The bishop pulled the king aside, and the pawn walked through.' },
      { id: '8WHDb', fen: '8/3P3p/6p1/8/2P5/4kP2/1p4PP/1r1BK3 b - - 0 1', line: 'Rxd1+ Kxd1 b1=Q#', say: 'White is about to make a queen, so you need a check every move.', after: 'You gave the rook so that your pawn could land with checkmate.' },
    ],
  },
  {
    id: 'back-rank', group: 'Checkmates', name: 'Back rank mate', about: 'A king trapped behind its own pawns.', theme: 'backRankMate',
    steps: [
      { id: 'BzNd4', fen: '6k1/4Rppp/8/8/8/2r2P2/P2r1P1P/6K1 w - - 0 2', line: 'Re8#', show: true, say: 'Black’s king is safe behind three pawns. Too safe: it has no way out.', after: 'A rook on the last rank, and the king can’t step forward. This decides more games than any other mate.' },
      { id: 'c1SA1', fen: '6k1/3r1ppp/8/8/2R5/3n1P1P/6P1/6K1 w - - 0 2', line: 'Rc8+ Rd8 Rxd8#', say: 'Black can put a rook in the way. Is that enough?', after: 'A block only helps if somebody protects it.' },
      { id: 'WS7qy', fen: '3r2k1/1p3p1p/p5p1/3r4/8/1R6/P4PPP/Q5K1 b - - 0 1', line: 'Rd1+ Qxd1 Rxd1#', say: 'White’s queen guards the back rank. But you have two rooks on the same file.', after: 'Count: two attackers against one guard.' },
      { id: 'SGEFE', fen: '4r2k/p1p2p1p/2pbqp2/3p4/3P4/P1N2Q1P/1PP2PP1/R5K1 b - - 0 1', line: 'Qe1+ Rxe1 Rxe1#', say: 'Same idea, but here the first piece in is worth a lot more.', after: 'The queen is a fair price for checkmate.' },
      { fen: '3r2k1/5ppp/8/8/8/8/R4PPP/6K1 w - - 0 1', line: 'h3', show: true, arrows: 'd8d1', say: 'Now it is you who is in danger: Black threatens mate on d1. Give your king a window.', after: 'One quiet pawn move, and the king can escape to h2. Make it before you need it.' },
    ],
  },
  {
    id: 'support', group: 'Checkmates', name: 'Queen with a helper', about: 'The most common mate of all.', theme: 'mateIn1',
    steps: [
      { id: 'qx5kW', fen: '7Q/5p2/p7/2kbRP2/8/4P3/3q2PK/8 b - - 0 1', line: 'Qxg2#', show: true, arrows: 'd5g2', say: 'Put the queen right next to the king, on a square another piece protects.', after: 'The bishop holds the queen up, and the queen covers every way out.' },
      { id: 'OkHpm', fen: '1Q6/1p4k1/p1p5/8/P7/4n1PP/4q1BK/8 b - - 1 1', line: 'Qxg2#', say: 'This time the helper is a knight.', after: 'The knight on e3 did its part from two steps away.' },
      { id: 'SsaDQ', fen: '2r5/p3kpQ1/2q1p3/4P1N1/1Pp5/P6p/6PP/2R4K b - - 0 1', line: 'Qxg2#', say: 'A pawn deep in enemy land is a helper too.', after: 'That is why a pawn next to your king is so dangerous.' },
      { id: 'uvQ84', fen: '7k/1p4rp/p1q5/2P5/1P1Q4/P3P3/2P3PP/5RK1 b - - 0 1', line: 'Qxg2#', say: 'Your rook on g7 is pinned by White’s queen. Can it still help?', after: 'Yes. A pinned piece still protects, because the king may never step into its reach.' },
      { id: 'PFHhj', fen: '4r1k1/p4ppp/8/8/8/5q2/PQ4RP/7K w - - 1 2', line: 'Qxg7#', say: 'Black threatens you as well, but it is your move.', after: 'Queen and rook on the same target. When both kings are in danger, being first is everything.' },
    ],
  },
  {
    id: 'smothered', group: 'Checkmates', name: 'Smothered mate', about: 'A knight, and a king with no room to breathe.', theme: 'smotheredMate',
    steps: [
      { id: 'Cc1ns', fen: 'r5nk/p2n2pp/2q4N/8/3P4/8/P4PPK/5R2 w - - 0 2', line: 'Nf7#', show: true, arrows: 'f7h8', say: 'Black’s king is boxed in by its own pieces. A knight check can’t be blocked.', after: 'Every square around the king is taken by a friend.' },
      { id: 'uhSU1', fen: '5rk1/pp4p1/4p2p/5p1Q/4nP2/1P3N2/1B4PP/6RK b - - 0 1', line: 'Nf2#', say: 'Look at White’s king in the corner.', after: 'White’s own rook and pawns shut the door.' },
      { id: 'BzR4i', fen: 'kn2Nq2/pp2p3/4B3/8/3b4/8/P5PK/3b4 w - - 0 2', line: 'Nc7#', say: 'It happens on the other side of the board too.', after: 'The same picture, in the other corner.' },
      { id: 'gDFj1', fen: '2k5/pp1r3p/2p1Q2B/5N2/2Pb2n1/8/P4qPP/3R3K b - - 0 1', line: 'Qg1+ Rxg1 Nf2#', say: 'The king still has g1 free. Make White fill that square.', after: 'The bishop protected the queen, so only the rook could take. And then it was in the way.' },
      { id: '131bq', fen: '1n3r1k/6pp/7N/8/3q4/8/Q4RPP/1q3BK1 w - - 1 2', line: 'Qg8+ Rxg8 Nf7#', say: 'The most famous one of all. You have seen every piece of it now.', after: 'People have been playing this trick for more than 500 years.' },
    ],
  },
  {
    id: 'sacrifice', group: 'Checkmates', name: 'Queen sacrifices', about: 'Give up the most to win it all.', theme: 'sacrifice',
    steps: [
      { id: 'NfjK2', fen: '6rk/1p1b1prp/2p5/p1qpP2Q/3NpP2/PP4P1/5K1R/7R w - - 0 2', line: 'Qxh7+ Rxh7 Rxh7#', show: true, arrows: 'h2h7', say: 'Two rooks stand behind your queen on the h-file. She goes first, and they finish the job.', after: 'The king had no free square, so opening the file was enough.' },
      { id: 'juzuy', fen: '6rk/1p5n/p2p1n2/2pP2r1/P1P1p1PQ/5PKR/1Pq5/7R w - - 0 2', line: 'Qxh7+ Nxh7 Rxh7#', say: 'Black’s king and the knight on f6 both guard h7. Count your attackers.', after: 'Three attackers beat two guards.' },
      { id: '8bsHC', fen: '4n1k1/3r1pp1/2p2n1q/1p1pQ1N1/p2P4/3P4/PP3PP1/2KNR3 w - - 1 2', line: 'Qxe8+ Nxe8 Rxe8#', say: 'Your rook backs up the queen on the e-file. Look at Black’s last rank.', after: 'Back rank mate again, with a queen as the entry fee.' },
      { id: 'JIgrj', fen: 'r5k1/1pp2pp1/7p/4P2n/8/1pP1PNqb/3Q2P1/1B1R3K w - - 1 2', line: 'Qd8+ Rxd8 Rxd8#', say: 'Black threatens mate on g2. Don’t defend. Look for something faster.', after: 'Checks come first. Black never got a turn to use the threat.' },
      { id: 'bvAck', fen: '4r1k1/Q1p1qppp/3b2n1/8/3P4/2P2N2/PP3PPP/R1B3K1 b - - 0 1', line: 'Qe1+ Nxe1 Rxe1#', say: 'White’s queen went shopping, and its rook is still at home behind the bishop.', after: 'Pieces that aren’t developed can’t defend.' },
    ],
  },
  {
    id: 'ladder', group: 'Checkmates', name: 'Two rooks', about: 'They take turns, and the king runs out of board.', theme: 'mateIn2',
    steps: [
      { fen: '8/5k2/8/R7/1R6/8/8/6K1 w - - 0 1', line: 'Rb6 Ke7 Ra7+ Kf8 Rb8#', show: true, say: 'One rook holds a rank, so the king can’t cross it. The other checks on the next. Then they swap jobs.', after: 'Up the board like a ladder, one rank at a time. Your king never had to help.' },
      { fen: '6k1/R7/1R6/8/8/8/8/6K1 w - - 0 1', line: 'Rb8#', say: 'One rook already holds the seventh rank. Take the last step.', after: 'The rook on a7 kept the king from stepping forward.' },
      { fen: '8/8/7k/8/8/5R2/6R1/6K1 w - - 0 1', line: 'Rh3#', say: 'It works sideways too. Your rook on g2 holds the whole g-file.', after: 'The same ladder, turned on its side.' },
      { fen: '8/8/8/k7/1R6/2R5/8/6K1 w - - 0 1', line: 'Rb8 Ka6 Ra3#', show: true, say: 'Now the king attacks your rook on b4. Slide it far away, but keep it on the same file.', after: 'From far away the rook does the same job, and the king can’t bother it.' },
      { id: '3EN37', fen: '1k4r1/ppp5/8/7p/P2P1R2/2P2R1K/6rP/8 w - - 0 2', line: 'Rf8+ Rxf8 Rxf8#', say: 'In real games, the king’s own pawns often do the first rook’s job. Finish it.', after: 'One rook was traded, and the other was right behind it.' },
    ],
  },
  {
    id: 'arabian', group: 'Checkmates', name: 'Rook and knight', about: 'The knight guards the rook, and the king is stuck.', theme: 'arabianMate',
    steps: [
      { id: 'IChbS', fen: '7k/5r2/4pN1p/8/8/1P4RP/1P4PK/4r3 w - - 0 2', line: 'Rg8#', show: true, arrows: 'f6g8 f6h7', say: 'A knight on f6 covers g8 and h7, the two squares a king in the corner needs. All that is missing is a rook.', after: 'The knight protected the rook and closed the last way out.' },
      { id: 'YlCVg', fen: '2r4k/1R5p/p3bNp1/8/4p3/P7/5P1K/8 w - - 1 2', line: 'Rxh7#', say: 'The same knight, the same corner. This time the rook comes from the side.', after: 'From f6 the knight protects h7 just as well as g8.' },
      { id: 'Mt97J', fen: '7k/6r1/2R2N1p/8/8/3p3P/6PK/rq6 w - - 1 2', line: 'Rc8+ Rg8 Rxg8#', say: 'Black can put a rook in the way. Look one move further.', after: 'Black could only delay it.' },
      { id: 'qhgR1', fen: '8/8/4N1pk/4P3/1R6/1nr5/5K2/8 w - - 1 2', line: 'Rh4#', say: 'No corner this time. See which squares your knight takes away, and which one Black’s own pawn blocks.', after: 'The knight covered g5 and g7, so one check on the h-file was enough.' },
      { id: 'skLZP', fen: '8/p7/5R1Q/1p4R1/8/3r1n1P/PP3k2/7K b - - 0 1', line: 'Rd1+ Rg1 Rxg1#', say: 'White has far more pieces, but the king in the corner is alone. Your king and knight are already there.', after: 'The knight on f3 was pinned, and it still protected your rook.' },
    ],
  },
  {
    id: 'opera', group: 'Checkmates', name: 'Rook and bishop', about: 'The bishop works from far away.', theme: 'operaMate',
    steps: [
      { id: 'TsLDm', fen: '5r2/6kp/p5p1/1p6/2b5/P3Q3/6PP/3B2K1 b - - 0 1', line: 'Rf1#', show: true, arrows: 'c4f1', say: 'Your bishop on c4 looks at f1, right next to the king. So the rook can go there safely.', after: 'The king can’t take a rook that a bishop protects, even from three squares away.' },
      { id: '2Pioa', fen: '8/5R2/1kp5/3p4/3P4/3Bbpr1/PPP4N/5K2 b - - 1 1', line: 'Rg1#', say: 'White is a knight ahead, but the king has hardly any room. Which check can’t it answer?', after: 'The bishop on e3 protected the rook and covered f2. The pawn on f3 did the rest.' },
      { id: 'c34nW', fen: '1k6/p1r2p2/Bp1Rp3/1N3p2/8/2P2qP1/1P6/1K6 w - - 0 2', line: 'Rd8+ Rc8 Rxc8#', say: 'Your bishop on a6 covers b7 and c8. Check the king, and don’t mind the block.', after: 'A block on c8 didn’t help, because the bishop looks there too.' },
      { id: 'kCnDb', fen: '2r4k/7p/3p2p1/p7/Q7/PP3P1b/5R1P/7K b - - 0 1', line: 'Rc1+ Rf1 Rxf1#', say: 'The queen on a4 is far from home, and your bishop on h3 covers the way out.', after: 'The bishop on h3 covered g2 and protected your rook on f1.' },
      { id: 'w3z6F', fen: '6kb/6r1/6B1/7r/3pR3/8/5P2/3R2K1 w - - 0 2', line: 'Re8#', say: 'Here the bishop won’t protect the rook. What is it doing on g6 instead?', after: 'The bishop on g6 covered f7 and h7, and Black’s own pieces filled the rest.' },
    ],
  },
  {
    id: 'bishops', group: 'Checkmates', name: 'Two bishops', about: 'Two long diagonals that cross like scissors.', theme: 'bodenMate',
    steps: [
      { id: 'E5P85', fen: 'r3kb1r/5ppp/p1p1p3/1B1p1b2/3P3B/1PP1P3/5PPP/R3K2R w KQkq - 0 2', line: 'Bxc6#', show: true, arrows: 'h4d8 c6e8', say: 'Your bishop on h4 already covers d8 and e7. The other one gives check on the crossing diagonal.', after: 'Every way out was covered or blocked by a friend.' },
      { id: 'hvmKs', fen: '4bk2/1p1nb3/p1p2pp1/2P1p2p/1P2P2P/P3BPP1/B3N1K1/8 w - - 0 2', line: 'Bh6#', say: 'Your bishop on a2 looks all the way to g8. Where does the other one belong?', after: 'One bishop gave check, and the other covered f7 and g8.' },
      { id: 'kM6EB', fen: '5k2/7p/p3p3/2bb4/2N3p1/P2B1P2/2P4P/1R5K b - - 0 1', line: 'Bxf3#', say: 'You can take the pawn on f3 with a pawn or with a bishop. Which one?', after: 'Only the bishop gives check, while the one on the other diagonal covers g1.' },
      { id: 'JEa1F', fen: '7R/p2kbp2/4p3/1p1p4/3P1P2/Q1Pb4/3B4/2KR4 b - - 0 1', line: 'Bxa3#', say: 'White’s queen just landed on a3. Taking it is good. See what else it does.', after: 'The bishop on d3 covered b1 and c2, so winning the queen was also checkmate.' },
      { id: 'CtPyV', fen: '8/2B2pkp/3P2p1/2p2b2/2P5/1P4P1/4Bb1P/7K b - - 0 1', line: 'Be4+ Bf3 Bxf3#', say: 'Your bishop on f2 covers g1. Bring in the other one.', after: 'White blocked, and you just took the blocker.' },
    ],
  },
  {
    id: 'f7', group: 'Checkmates', name: 'The weak square f7', about: 'At the start, only the king guards it. For Black, look at f2.', theme: 'attackingF2F7',
    steps: [
      { id: 'eJdEh', fen: 'r2qk2r/1p3pbp/p1n3p1/4p2n/4P3/2NB1Q2/PPP3PP/R1B2RK1 w kq - 1 2', line: 'Qxf7#', show: true, arrows: 'f1f7', say: 'Nothing but the king guards f7. Your queen attacks it, and the rook on f1 backs her up.', after: 'One attacker is not enough. With two, the king can’t take back.' },
      { id: 'T2efR', fen: 'r3kr2/1p4p1/p1np1q1p/3Np3/4P3/8/PPP2PPP/R2QK2R b KQq - 1 1', line: 'Qxf2#', say: 'The knight on d5 attacks your queen. Before you run, look at f2.', after: 'The rook on f8 was behind the queen all along.' },
      { id: 'iYQ05', fen: 'r2qk1nb/1pp2p2/p2p4/8/PNBnP3/5QB1/1PP5/R3K3 w Qq - 0 2', line: 'Qxf7#', say: 'The knight on d4 attacks your queen. Is there something better than moving away?', after: 'This time the bishop on c4 was the helper.' },
      { id: 's9s8o', fen: 'r2qkb1r/ppp2p1p/2np3p/8/2BpP3/1QP2b1P/PP3PP1/RN2K2R w KQkq - 0 2', line: 'Bxf7+ Kd7 Qe6#', say: 'You could take back on f3. But your bishop and queen both aim at f7.', after: 'The bishop on f7 drove the king out, and protected the queen on e6.' },
      { id: '0Axem', fen: 'rnb1k2r/pp2nppp/1q2p3/2bpP3/8/2P2N2/PP1N1PPP/R1BQKB1R b KQkq - 1 1', line: 'Bxf2+ Ke2 Qe3#', say: 'Now f2. Your queen stands behind your bishop on the same diagonal.', after: 'White’s own pieces left the king nowhere to go.' },
    ],
  },
  {
    id: 'defend', group: 'Defense', name: 'Answer a check', about: 'Block it, step away, and hit back if you can.', theme: 'defensiveMove',
    steps: [
      { id: 'm4LRf', fen: '8/7k/p3p3/Pp2Pr2/1Pp4q/2PpR3/3Q3K/8 w - - 0 2', line: 'Rh3 Qxh3+ Kxh3', show: true, arrows: 'h3h7', say: 'The queen on h4 gives check. You could run. Better: block with the rook, because Black’s own king stands behind the queen.', after: 'She was pinned and couldn’t leave the h-file. The best block is one that attacks.' },
      { id: '7izWa', fen: '1k6/pp3p2/1b6/1Pp1Q3/3N4/P3PNK1/q6P/8 b - - 1 1', line: 'Bc7 Qxc7+ Kxc7', say: 'The queen on e5 gives check. Find a block that hits back.', after: 'The same trick on a diagonal: White’s king was behind the queen.' },
      { id: 'gRaYZ', fen: '2r1b1k1/8/p3Q2p/6p1/6P1/2q4P/2P5/2KR2R1 b - - 0 1', line: 'Bf7 Qxc8+ Qxc8', say: 'The queen on e6 gives check, and attacks your rook on c8 as well. One move answers both.', after: 'The bishop blocked the check and attacked the queen. Your own queen guarded the rook all along.' },
      { id: 'bEGbX', fen: '8/1P3pp1/6kp/1r6/8/R7/1K6/8 w - - 1 2', line: 'Rb3 Rxb7 Rxb7', say: 'You are in check, and your pawn on b7 is one step from the end. Block in a way that keeps it safe.', after: 'If Black had taken on b3, you would take back and make a queen.' },
      { id: 'xpfFA', fen: '8/p7/1pp1k3/2p1Pp1N/2P2P1n/1P3K2/P7/8 w - - 1 2', line: 'Kg3 Ng6 Ng7+', say: 'Sometimes the king has to step away. Make the step do something.', after: 'Your king attacked the knight and won time. Then your own knight went to work.' },
    ],
  },
  {
    id: 'escape', group: 'Defense', name: 'Save a lost game', about: 'Stalemate, endless checks, and giving up the last piece.', theme: 'defensiveMove',
    steps: [
      { fen: '1Q6/8/8/8/6p1/7k/5q2/7K w - - 0 1', line: 'Qg3+', show: true, arrows: 'b8g3', say: 'Black is about to mate you. But your king has no safe square, so if you also lose the queen, you have no legal move. That is stalemate, and a draw. Give her away!', after: 'Black has to take, with the king or the queen. Either way it is stalemate.' },
      { fen: '6Q1/p7/7r/8/1p6/k7/2q5/K7 w - - 0 1', line: 'Qb3+', say: 'Black is ahead by a rook and threatens mate. Your king can’t move. What does that tell you?', after: 'Take it or not, there is no win. Never give up while there is a trick left.' },
      { fen: '6k1/6p1/8/7Q/8/7P/1qr3P1/7K w - - 0 1', line: 'Qe8+ Kh7 Qh5+ Kg8 Qe8+', show: true, say: 'Black has an extra rook, and it is about to hurt. But the king can’t get away from your checks.', after: 'Round and round. If the same position comes up three times, the game is a draw. This is called perpetual check.' },
      { fen: '8/5pkp/8/3Q4/8/7P/1qr3P1/7K w - - 0 1', line: 'Qg5+ Kf8 Qd8+ Kg7 Qg5+', say: 'The same idea with other pawns. Check from a square where you can keep going.', after: 'There is a hole in the pawns around the king, and your queen goes in and out of it.' },
      { fen: '8/8/8/8/3b1N2/8/3kp3/7K w - - 0 1', line: 'Nxe2', say: 'Black’s last pawn is about to become a queen. What is it worth to stop it?', after: 'A king and a bishop alone can’t give checkmate, so this is a draw. When you are losing, go for the last pawn.' },
    ],
  },
  {
    id: 'files', group: 'Plans', name: 'Rooks and open files', about: 'Where rooks belong, and what they do there.',
    steps: [
      { fen: 'r5k1/pp3ppp/2p1p3/8/8/2P1P3/PP3PPP/R5K1 w - - 0 1', line: 'Rd1', show: true, arrows: 'd1d8', say: 'There are no pawns on the d-file, so it is open. Rooks need open roads. Take it before Black does.', after: 'The rook went from doing nothing to controlling the whole file.' },
      { fen: 'r5k1/pp3ppp/2p1p3/8/8/2P1P3/PP3PPP/3R2K1 w - - 0 1', line: 'Rd7', show: true, say: 'You own the file. Now use it to break in, on the rank where Black’s pawns still stand.', after: 'A rook on the seventh rank attacks pawns from the side and keeps the king at home.' },
      { id: 'Am6fr', fen: 'k7/1Rp5/p1r5/6r1/4pp2/8/P3KP2/1R6 w - - 1 2', line: 'Rb8+ Ka7 R1b7#', say: 'Two rooks on one open file are twice as strong. Finish it.', after: 'One rook gives check, the other protects it.' },
      { id: 'OKlfw', fen: '6k1/1p3R1p/p5r1/7K/1P6/P4R1P/3r4/8 w - - 1 2', line: 'Rf8+ Kg7 R3f7#', say: 'The same teamwork on the f-file. Your king helps by guarding squares.', after: 'Rooks work best in pairs.' },
    ],
  },
  {
    id: 'outposts', group: 'Plans', name: 'Strong squares for knights', about: 'A home where no pawn can chase you.',
    steps: [
      { fen: 'r4rk1/1p1n1ppp/p2p4/2p1p3/2P1P3/2N5/PP3PPP/R4RK1 w - - 0 1', line: 'Nd5', show: true, arrows: 'c3d5', say: 'Black’s c and e pawns have both moved past d5. No pawn can ever attack a piece there. That is called an outpost.', after: 'Your pawns protect it, and Black’s can’t bother it. This knight may stay all game.' },
      { fen: 'r2q1rk1/pp2bppp/3p1n2/2p1p1B1/2P1P3/2N5/PP3PPP/R2Q1RK1 w - - 0 1', line: 'Bxf6 Bxf6 Nd5', show: true, say: 'Here Black’s knight fights for d5. Swap it off first, then move in.', after: 'You traded the only piece that could challenge your knight. Black’s bishop is stuck on dark squares, and d5 is a light one.' },
      { fen: 'rnq2rk1/pp3ppp/3p4/2pNp3/2P1P3/8/PP2QPPP/R4RK1 w - - 0 1', line: 'Ne7+ Kh8 Nxc8', say: 'A knight in the middle reaches eight squares. One of them wins at once.', after: 'Good squares lead to good tactics.' },
      { id: '7aBNI', fen: '6k1/5ppp/p3p3/1p4n1/3p4/P2P1P2/1PB2PK1/8 w - - 1 2', line: 'f4 h5 fxg5', say: 'The opposite of an outpost: Black’s knight on g5 can be chased by a pawn. Does it have anywhere to go?', after: 'It had no safe square left. Before you place a knight, ask what can chase it.' },
    ],
  },
  {
    id: 'passed', group: 'Plans', name: 'Passed pawns', about: 'Pawns that nothing can stop.', theme: 'advancedPawn',
    steps: [
      { id: 'wknTn', fen: '8/7K/5kP1/8/8/5p2/8/8 w - - 1 2', line: 'g7 Ke5 g8=Q', show: true, say: 'No enemy pawn is in front of your g-pawn or beside its path. It is a passed pawn, so run.', after: 'Your king guarded the last square, so nothing could stop it.' },
      { id: 'Bryqy', fen: '8/8/8/1KP5/1P5k/6p1/8/8 b - - 0 1', line: 'g2 c6 g1=Q', say: 'Both sides have a passed pawn. Who is faster?', after: 'In a race, count the moves. You needed two, White needed three.' },
      { id: '8icVT', fen: '8/8/p7/1p6/3p4/4p2Q/PP1k4/5K2 b - - 0 1', line: 'e2+ Kg2 e1=Q', say: 'White has a queen, but your pawn is two steps from the end.', after: 'Even a queen can’t always stop a pawn that moves with check.' },
      { id: 'bep7b', fen: '1b6/8/1PP3p1/4k2p/1K3p1P/8/8/8 w - - 0 2', line: 'c7 Bxc7 bxc7', say: 'Two passed pawns side by side can beat a bishop. Which one goes first?', after: 'One pawn is lost, and the other can’t be stopped.' },
      { fen: '8/ppp3k1/8/PPP5/8/8/6K1/8 w - - 0 1', line: 'b6 axb6 c6 bxc6 a6', show: true, say: 'Three against three, and nothing is passed. Yet White can force a pawn through by giving two away.', after: 'The road for the a-pawn is open, and Black’s king is too far away. This is called a breakthrough.' },
    ],
  },
  {
    id: 'trade', group: 'Plans', name: 'Trade into a win', about: 'When you are ahead, make the game simple.',
    steps: [
      { fen: '6k1/5pp1/4q2p/8/8/4Q3/5PPP/4N1K1 w - - 0 1', line: 'Qxe6 fxe6 Nd3', show: true, say: 'You are a knight ahead. With the queens gone, Black has far fewer ways to trick you.', after: 'The fewer pieces are left, the more your extra one counts.' },
      { id: '42ZfI', fen: '8/pp5k/8/2p1p1Rq/3p4/2PP3r/PP4QK/8 w - - 0 2', line: 'Qxh3 Qxh3+ Kxh3', say: 'You are in check. Find the capture that trades almost everything.', after: 'You have a rook, and Black has only pawns.' },
      { id: 'nx1Pu', fen: '8/6pk/4P1qp/8/4KQ2/6P1/8/8 w - - 1 2', line: 'Qf5 Qxf5+ Kxf5', say: 'You are in check. Your pawn on e6 will win the game, if only the queens were gone.', after: 'Your queen blocked the check and pinned Black’s, so the trade was forced.' },
      { id: 'hiFEx', fen: '2K2q1k/3R2p1/2P5/8/7P/8/8/8 w - - 1 2', line: 'Rd8 Qxd8+ Kxd8', say: 'You are in check, and Black has a queen for your rook. Even so, there is a trade that wins.', after: 'Nothing can stop the c-pawn now. What matters is what is left on the board.' },
      { id: 'zS9Ch', fen: '8/6kP/6r1/6PK/8/8/8/8 w - - 1 2', line: 'h8=Q+ Kxh8 Kxg6', say: 'Black’s king guards the rook. Your h-pawn can’t live long, so use it.', after: 'You gave up a pawn to win a rook, and the last pawn will become a queen.' },
    ],
  },
  {
    id: 'promotion', group: 'Endings', name: 'Make a queen', about: 'The last steps of a pawn, and when not to pick a queen.', theme: 'promotion',
    steps: [
      { id: 'ix7c6', fen: '4k3/3n2K1/7P/8/8/8/8/8 w - - 1 2', line: 'h7 Ke7 h8=Q', show: true, say: 'A knight wants to stop your pawn. Check whether it can get there in time.', after: 'Your king covered f6 and f8, the two squares the knight needed.' },
      { id: 'NShQx', fen: '8/1K6/2Pk4/8/8/8/7b/8 w - - 1 2', line: 'c7 Bf4 c8=Q', say: 'The bishop on h2 watches the diagonal to c7. But what is standing on it?', after: 'Black’s own king was in the bishop’s way, and yours guarded the last two squares.' },
      { id: 'VhIcN', fen: '6R1/8/8/8/8/5pp1/6k1/4K3 b - - 1 1', line: 'f2+ Ke2 f1=Q+', say: 'A rook is behind one of your pawns. The other one can move with check.', after: 'Your king stood beside the pawns and held them up.' },
      { id: 'X7iLj', fen: '8/8/8/8/7p/5K1k/P3Q1p1/8 b - - 1 1', line: 'g1=N+ Kf2 Nxe2', say: 'A pawn can become any piece but a king. Which one attacks the king and the queen at once?', after: 'A knight is a rare choice, but it won the queen on the spot.' },
      { id: 'Yb5Fq', fen: '2R5/8/8/3p1k2/P5p1/1P4K1/2P2p1r/8 b - - 1 1', line: 'f1=N#', say: 'A new queen would be strong. Something smaller ends the game right now.', after: 'Only a knight gives check from there, and the king had no way out.' },
    ],
  },
  {
    id: 'king-pawn', group: 'Endings', name: 'Kings and pawns', about: 'With little left, the king is a strong piece.', theme: 'pawnEndgame',
    steps: [
      { id: 'j16nJ', fen: '8/5k2/5P2/5K2/1p6/8/8/8 b - - 1 1', line: 'b3 Ke4 b2', show: true, say: 'Can White’s king catch your pawn? Picture a square from the pawn to the last rank, as wide as it is long. If the king can’t step into it, the pawn gets through alone.', after: 'White was one step too late.' },
      { id: 'PqtF6', fen: '8/8/K7/R2pk3/r7/8/PP6/8 b - - 1 1', line: 'Rxa5+ Kxa5 d4', say: 'Both rooks can go. Afterwards, who catches whose pawn?', after: 'The rook trade pulled White’s king to the edge, too far from your pawn.' },
      { fen: '8/4k3/8/8/4K3/4P3/8/8 w - - 0 1', line: 'Ke5', show: true, say: 'Now the kings. Step in front of Black’s king, with one square between you.', after: 'Black has to move, and must step aside. This is called the opposition: whoever does not have to move is winning the fight.' },
      { fen: '8/4k3/8/8/3KP3/8/8/8 w - - 0 1', line: 'Ke5', say: 'Only one move wins. Take the opposition.', after: 'When Black steps to one side, you go around the other, and the pawn walks up behind your king.' },
      { fen: '8/8/8/8/3k4/4p3/4K3/8 w - - 0 1', line: 'Ke1 Kd3 Kd1', say: 'Now you are defending. Go back so that you can meet the king face to face.', after: 'If the pawn moves up with check, you go to e1, and Black has to give up the pawn or allow stalemate.' },
    ],
  },
  {
    id: 'rook-endings', group: 'Endings', name: 'Rook endings', about: 'The most common ending, and its handiest tricks.', theme: 'rookEndgame',
    steps: [
      { fen: '8/5pk1/6p1/P6p/7P/1r4P1/5P2/3R2K1 w - - 0 1', line: 'Ra1', show: true, arrows: 'a1a8', say: 'Rooks belong behind passed pawns. Every step your pawn takes gives the rook more room.', after: 'In front of the pawn it would be in the way. Behind it, it pushes.' },
      { id: '0lF9z', fen: '7R/5p2/1r3k2/8/5K2/8/8/8 w - - 1 2', line: 'Rh6+ Ke7 Rxb6', say: 'Black’s king and rook are both on the sixth rank.', after: 'Always look for this when a king and rook share a line.' },
      { id: 'rUMnv', fen: '2k5/8/2K5/r7/8/8/8/7R w - - 1 2', line: 'Rh8#', say: 'Your king stands right in front of the other one. What does it take away?', after: 'Your king covered all three squares in front, so one check was enough.' },
      { fen: 'R7/P4k2/8/8/8/8/r7/6K1 w - - 0 1', line: 'Rh8 Rxa7 Rh7+', say: 'Your rook is in the way of your own pawn. Move it, and set a trap at the same time.', after: 'Black had to take the pawn, and lost the rook. If the king comes closer instead, you make a queen.' },
      { id: 'bpsH5', fen: '8/8/7p/p2r4/4k1P1/R5KP/8/8 b - - 1 1', line: 'Rd3+ Rxd3 Kxd3', say: 'Would you win without the rooks? Look at your a-pawn, and how far away White’s king is.', after: 'Now it is only kings and pawns, and nobody can catch the pawn on a5.' },
    ],
  },
]

/** The moves of a step. Throws on an illegal one, so a slip in the list can't go unnoticed. */
export function read(step: Step): { uci: string; san: string }[] {
  const pos = position(step.fen)
  return step.line.split(' ').map((written) => {
    const move = parseSan(pos, written) as NormalMove | undefined
    if (!move) throw new Error(`${written} is not a legal move in: ${step.line}`)
    // chessops writes castling as king-takes-rook; the board expects e1g1.
    const side = castlingSide(pos, move)
    const uci = side ? makeSquare(move.from) + makeSquare(kingCastlesTo(pos.turn, side)) : makeUci(move)
    return { uci, san: makeSanAndPlay(pos, move) }
  })
}
