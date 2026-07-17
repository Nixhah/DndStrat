# Warcaster — D&D 5e Combat Strategist

A zero-dependency prototype for planning and running D&D fights: a tactical
battlemap, initiative tracking, an SRD monster/spell database, and full
concentration/duration bookkeeping. Encounters autosave to `localStorage`.

## Run it

It's static files — serve the folder and open it:

```bash
python3 -m http.server 8765 --bind 127.0.0.1
# then visit http://localhost:8765
```

(Opening `index.html` via `file://` also works, but a server is cleaner.)
Add `#demo` to the URL to auto-load the sample fight.

## Features

- **Battlemap** (canvas, 5-ft grid)
  - **Move**: drag tokens along a **terrain-aware** least-cost route (Dijkstra) that runs
    **straight in the open and only bends around walls / difficult terrain**; the dashed
    path shows its foot-cost and the movement left after it. Distances use the **accurate
    5e diagonal rule** (diagonals cost 5, 10, 5, 10… ft), applied consistently to movement,
    measurement, spell ranges, and burst radii. During combat each combatant has a
    **movement budget** (its speed, refreshed at the start of its turn): the blue overlay
    shrinks to the distance it can *still* go this turn, and a drop that overspends the
    budget or can't be reached (walled off) is **refused**. Out of combat, placement is
    free. Remaining movement shows on the map readout and each card (`🏃 20/30ft`).
  - **Walls**: paint cover/obstacles (block movement *and* line-of-sight).
  - **Terrain**: paint difficult terrain (green hatch) that costs double to enter.
  - **Measure**: distance between any two cells (5e diagonal rules).
  - **Target**: attacker → target reports range, **line-of-sight** (Bresenham through
    walls), and hit chance (advantage from conditions).
  - **Aim**: spell/area targeting — see below.
  - HP rings, active-turn highlight, downed markers, and **multi-cell tokens for Large+
    creatures** (Large 2×2, Huge 3×3, Gargantuan 4×4) — selectable anywhere on their
    footprint; movement, placement and pathing require the whole footprint to fit, so a
    Large creature can't squeeze through a 1-square gap a Medium one can.
- **Spell / AoE aiming** — Aim mode draws a live area template that follows the cursor:
  **circle** (burst), **cube**, **cone** (5e 53° spread), and **line**. Pick an SRD
  spell to preset its shape/size, or free-aim any shape. The overlay lists every
  creature caught, flags **friendly fire** on your own party, and **Apply** rolls each
  target's saving throw, then deals typed damage (halved on a save, adjusted for
  resistance/immunity/vulnerability) and applies the spell's condition to those who fail.
  - **Circle/cube** follow the cursor; **cone/line** are **press-and-drag** from the
    origin (on a token or cell) to set direction, then stay put until re-aimed.
  - **Line-of-sight aware**: the blast will not wrap around a wall corner — a cell is only
    hit if an unblocked straight line reaches it from the point of origin (5e rule).
  - **Range validation**: select the caster's token and a dashed line shows the distance
    from caster to the effect's origin, flagged ✓ in range or ✗ out of range (spell's range).
  - **Move-to-cast**: when the placement is out of range, a gold path + ghost ring shows the
    nearest spot the caster can reach (terrain-aware, with line-of-sight to the target), and
    **Apply first walks the caster there** — spending its movement for the turn — then casts.
    Flagged if the step needs a Dash or exceeds the movement left; cone/line re-anchor to the
    caster's new square.
- **Initiative & turns** — roll `d20 + mod`, auto-sorted order, "Next Turn" advances
  rounds, skips the downed, and **ticks effect durations** at the top of each round.
- **Full stat blocks** — every combatant carries the complete 5e sheet: six **ability
  scores** (with derived modifiers & passive Perception), **saving-throw** proficiencies,
  proficiency bonus, CR, **damage resistances / immunities / vulnerabilities**, **condition
  immunities**, **senses** (darkvision, blindsight, tremorsense, truesight), and extra
  **movement modes** (fly, swim, climb, burrow). Hit 📊 on any card to expand its stat block.
- **Full custom editor** — the *Custom* tab is a complete stat-block editor. Set every field
  above (ability scores with live modifiers, save proficiencies, defenses as toggle chips,
  senses, speeds, notes) when adding a combatant, or hit ✎ on any card to edit an existing
  one in place — SRD monsters included.
- **SRD import** — ~32 monsters with full stat blocks (ability scores, saves, defenses,
  senses, incl. **legendary actions** and spellcasters) and the **full SRD 5.1 (2014)
  spell list** — all ~312 spells across every level (range, duration, concentration, save,
  damage dice & type, area template). Searchable.
- **Spellcasting** — hit ✨ on any caster to cast: **rolls the target's saving throw** against
  the caster's spell save DC (fail → full effect, success → half damage / no condition),
  honors **damage type** vs resistances/immunities and **condition immunities**, applies
  conditions with a duration, and starts **concentration** (breaking any prior concentration).
- **Concentration & durations** — concentration-linked effects show a `✦` and a round
  timer; taking damage pops a **concentration save** prompt (DC = max(10, ½ damage));
  dropping to 0 HP or failing the save ends all linked effects automatically.
- **Encounter analysis** — action economy (legendary actions included), HP pools,
  damage-per-round from AC/to-hit, rounds-to-win vs rounds-to-lose, and a difficulty
  verdict (Easy → Deadly).
- **Tactical advisor** — focus-fire target, biggest threat to control, casters to
  interrupt, low-HP allies, positioning/chokepoint tips, plus stat-driven warnings:
  damage vulnerabilities to exploit, resistances/immunities to route around, control
  spells wasted on condition-immune foes, and flyers to bring ranged answers for.
- **Combat log** — running record of damage, turns, spells, and expiring effects.

## Layout

```
index.html        markup / shell
css/styles.css    styles
js/srd.js         SRD 5.1 monster + spell data (CC-BY-4.0, WotC)
js/app.js         state, combat logic, battlemap, rendering
```

## Notes

The difficulty and hit-chance math is a deliberate gut-check built from HP, AC, to-hit,
attacks, and legendary actions. Spell save-for-half is assumed to succeed (halved). It
ignores resistances, positioning nuance, and luck — use it to size a fight, not to
resolve it.
