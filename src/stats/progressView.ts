// The top of the Stats screen: are you getting better? Numbers and our own words only, so safe as HTML.
import { chart } from '../screens'
import type { Entry } from './breakdown'
import { lineChart } from './lineChart'
import { accuracyLine, change, SPAN, verdict, type mainRating } from './progress'
import './progress.css'

const against = (by: number | undefined, count: number, unit = '', kind = '') => {
  const left = SPAN * 2 - count
  if (by === undefined) return `${left} more ${kind}${left === 1 ? 'game' : 'games'} to see a trend`
  const same = `the ${SPAN} before`
  return by ? `Last ${SPAN} games: <b class="${by > 0 ? 'up' : 'down'}">${Math.abs(by)}${unit} ${by > 0 ? 'higher' : 'lower'}</b> than ${same}` : `Last ${SPAN} games: same as ${same}`
}

export function progressHtml(rating: NonNullable<ReturnType<typeof mainRating>>, entries: Entry[]): string {
  const { each, line } = accuracyLine(entries)
  const ratings = rating.games.map((g) => g.rating)
  const [ratingBy, accuracyBy] = [change(ratings), change(each)]
  const card = (title: string, value: string, note: string, picture: string) =>
    `<section class="trend"><h3>${title}</h3><b class="now">${value}</b><p class="quiet">${note}</p>${picture}</section>`
  const estimate = rating.name === 'Estimated rating'
  const early = estimate && ratings.length < SPAN ? `A first guess from ${ratings.length} ${ratings.length === 1 ? 'game' : 'games'}. ` : estimate ? 'From your results against the bots. ' : ''
  return `
    <p class="verdict">${verdict(ratingBy, accuracyBy) ?? 'Keep playing to see if you’re getting better'}</p>
    <div class="trends">
      ${card(rating.name, String(ratings.at(-1)), early + against(ratingBy && Math.round(ratingBy), ratings.length), ratings.length < 2 ? '' : chart(rating.games, `Your ${rating.name} after each game`, 400))}
      ${each.length ? card('Accuracy', `${line.at(-1)!.toFixed(1)}%`, against(accuracyBy, each.length, ' points', 'reviewed '), each.length < 2 ? '' : lineChart(
        line.map((value, i) => ({ value, tip: `Game ${i + 1}: ${each[i].toFixed(1)}%. Average: ${value.toFixed(1)}%` })),
        `Your accuracy, averaged over ${SPAN} games`, { step: 10, pad: 1, top: 100, width: 400 })) : ''}
    </div>`
}
