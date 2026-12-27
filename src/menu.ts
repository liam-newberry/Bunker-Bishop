// The Mac menu bar. It only presses the same buttons and settings the window has.
import { CheckMenuItem, Menu, MenuItem, PredefinedMenuItem, Submenu } from '@tauri-apps/api/menu'
import { getCurrentWindow } from '@tauri-apps/api/window'
import { leave } from './closing'
import { getPref, setPref } from './prefs'
import { applySettings, CHOICES, showGuide } from './screens'
import { setVolume, volume } from './sound'

export interface MenuActions {
  open: (screen: 'today' | 'play' | 'tournaments' | 'saved' | 'online' | 'improve' | 'explore' | 'import' | 'stats' | 'awards' | 'puzzles' | 'lessons' | 'openings' | 'endgames' | 'vision' | 'settings' | 'about') => void
  /** Opens quick search. */
  find: () => void
  /** Presses a button on the screen that is showing, if it is there and usable. */
  press: (id: 'flip' | 'draw' | 'resign' | 'export' | 'newgame') => void
  /** A setting changed from the menu; redraw anything that shows it. */
  changed: () => void
}

const item = (text: string, action: () => void, accelerator?: string) =>
  MenuItem.new({ text, accelerator, action: () => void (document.querySelector('dialog[open]') || action()) })

type Kind = Parameters<typeof PredefinedMenuItem.new>[0]
const system = (name: string, text?: string) => PredefinedMenuItem.new({ item: name, text } as Kind)
const line = () => system('Separator')

export async function installMenu({ open, find, press, changed }: MenuActions) {
  const ticks: (() => Promise<void>)[] = []
  /** Matches the ticks to the saved settings, wherever they were changed. */
  const sync = () => Promise.all(ticks.map((tick) => tick()))

  async function check(text: string, on: () => boolean, toggle: () => void) {
    const box = await CheckMenuItem.new({
      text,
      checked: on(),
      action: () => {
        toggle()
        applySettings()
        changed()
        void sync() // a click flips the tick by itself, so set them all again
      },
    })
    ticks.push(() => box.setChecked(on()))
    return box
  }

  const choices = await Promise.all(
    CHOICES.map(async ({ key, title, options }) =>
      Submenu.new({
        text: title,
        items: await Promise.all(
          options.map((v) => check(v, () => document.body.dataset[key] === v, () => setPref(key, v))),
        ),
      }),
    ),
  )
  let loud = volume || 0.8
  const submenu = async (text: string, items: Promise<unknown>[]) =>
    Submenu.new({ text, items: (await Promise.all(items)) as MenuItem[] })

  const menu = await Menu.new({
    items: await Promise.all([
      submenu('Bunker Bishop', [
        item('About Bunker Bishop', () => open('about')), line(),
        item('Settings…', () => open('settings'), 'CmdOrCtrl+,'), line(),
        system('Hide', 'Hide Bunker Bishop'), system('HideOthers'), system('ShowAll'), line(),
        // Not the system's own, which stops the app before the last writes are done.
        MenuItem.new({ text: 'Quit Bunker Bishop', accelerator: 'CmdOrCtrl+Q', action: () => void leave(() => getCurrentWindow().destroy()) }),
      ]),
      submenu('File', [
        item('New Game', () => press('newgame'), 'CmdOrCtrl+N'),
        item('Import PGN…', () => open('import'), 'CmdOrCtrl+O'),
        item('Export PGN…', () => press('export'), 'CmdOrCtrl+E'), line(),
        system('CloseWindow'),
      ]),
      // Without these, copy and paste stop working in text boxes.
      submenu('Edit', [system('Undo'), system('Redo'), line(), system('Cut'), system('Copy'), system('Paste'), system('SelectAll')]),
      submenu('View', [
        item('Search…', find, 'CmdOrCtrl+K'), line(),
        item('Today', () => open('today'), 'CmdOrCtrl+T'),
        item('Play', () => open('play'), 'CmdOrCtrl+1'),
        item('Tournaments', () => open('tournaments')),
        item('Saved Games', () => open('saved'), 'CmdOrCtrl+2'),
        item('Online Games', () => open('online'), 'CmdOrCtrl+3'),
        item('Improve', () => open('improve'), 'CmdOrCtrl+4'),
        item('Analysis', () => open('explore'), 'CmdOrCtrl+5'),
        item('Stats', () => open('stats'), 'CmdOrCtrl+6'),
        item('Awards', () => open('awards'), 'CmdOrCtrl+7'),
        item('Puzzles', () => open('puzzles'), 'CmdOrCtrl+8'),
        item('Lessons', () => open('lessons'), 'CmdOrCtrl+L'),
        item('Openings', () => open('openings'), 'CmdOrCtrl+9'),
        item('Endgames', () => open('endgames'), 'CmdOrCtrl+0'),
        item('Board Vision', () => open('vision')), line(),
        ...choices.map((c) => Promise.resolve(c)),
        check('Letters and Numbers', () => getPref('coords') !== 'off', () => setPref('coords', getPref('coords') === 'off' ? 'on' : 'off')),
        line(), system('Fullscreen'),
      ]),
      submenu('Game', [
        item('Flip Board', () => press('flip'), 'CmdOrCtrl+F'),
        item('Offer Draw', () => press('draw'), 'CmdOrCtrl+D'),
        item('Resign', () => press('resign')), line(),
        check('Sound', () => volume > 0, () => {
          if (volume > 0) (loud = volume), setVolume(0)
          else setVolume(loud)
        }),
      ]),
      submenu('Window', [system('Minimize'), system('Maximize')]),
      submenu('Help', [item('First-Time Guide', showGuide)]),
    ]),
  })
  await menu.setAsAppMenu()
  return { sync, menu }
}
