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

export const LESSONS: Lesson[] = [
  {
    id: 'opening', group: 'First moves', name: 'How to start a game', about: 'Center, pieces out, king safe.',
    steps: [
      { fen: START, line: 'e4', show: true, say: 'Start with a pawn in the center. It takes up space, and lets your bishop and queen out.', after: 'The pawn on e4 also keeps enemy pieces off d5 and f5.' },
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
