# My résumé

A static résumé rendered from `resume.json`, plus a Three.js mountain rally game.

Run locally with `python3 -m http.server 8080`, then open `http://localhost:8080`.
The game lives at `rally.html`; the little car doing donuts on the résumé links to it.
Serve over HTTP rather than opening the HTML as a local file so the modules and résumé data can load.

Arrow keys or WASD drive, Space pulls the handbrake, E reads the nearby project,
R restarts at the latest checkpoint, and Escape pauses and opens the sheet (the Projects
button does the same; on phones it is the menu button). The sheet has three tabs: Projects
lists all nine with read and drive actions next to a minimap and the secrets count, Controls
lists the keys and gamepad buttons, and Settings holds graphics, sound and the feature toggles.
The intro offers Start the descent (Enter), Take the tour (the Chauffeur) and Read all nine as a list.
With a saved checkpoint the main button reads Continue from that lookout. Every summit start (Start, New run, R before the first lookout)
places the car on the start line for a short ready, set, go (input is held until go, so the clock
starts at the line right after it). One context hint at a time sits above the status line (drive,
steer, slide before the first hairpin on keyboard only, E to read at a lookout, esc for projects) and each is retired
for good once used.
G toggles the ghost, T the Chauffeur, P photo mode; Chauffeur and photo mode also sit in the sheet's
Controls tab, and a standard gamepad works too. On touch devices, turn to landscape:
hold the left or right button on the left to steer, GAS and BRAKE on the right to drive and reverse,
and the strip above them for the handbrake. Even moderate turns at speed start a slide;
a short handbrake tap helps initiate it, and throttle sustains it after release.
Quick countersteering catches the rear, with grip returning
progressively and most of the cornering momentum retained. Sound is optional. Discovered places
are saved in local storage. The game needs WebGL 2.

Graphics default to Balanced: up to 60 FPS, a 2.1 megapixel budget that scales
down under load, and a moon shadow map refreshed as the camera moves. Open Settings in the sheet
to pick Energy saver (30 FPS, no dynamic shadows) or
High detail (120 FPS, sharper shadows, larger pixel budget); the choice is saved on this device. Physics runs at the same fixed rate in every mode.
The intro is a still view. Rendering stops while a menu is open, the window is
unfocused, the tab is hidden, or the phone shows the rotation notice. Project
camera motion runs at up to 30 FPS; with reduced motion it stops rendering after the
camera settles. Terrain tiles and scenery batches are culled outside the camera view.
Shaders for every graphics setting and sign/effect textures are prepared during loading.
Lamps, camp lights, lookout and jump signs, the campfire, the cable car cabin and the crash
flash keep their additive glow and also borrow real point lights from a small fixed pool
(`js/rally/render/light-pool.js`): none on Energy saver, two on Balanced, four on High detail.
The nearest sources get the lights and crossfade as you drive; the light count only changes
with the graphics setting, so jumps, crashes, visits to new areas and switching the setting
never compile lighting shaders mid-drive.

Every lookout is a checkpoint, saved as you drive through its coloured marker.
Brake to a stop there: the lookout card appears, the camera moves closer and E becomes available. Press E
or tap Read this project to open a scrollable side card while the camera slowly sways left
and right around the initial view. The card shows the role, employer, period, location,
the project quote with its link, the stack, then Results before Actions. The previous and
next buttons, the left and right arrow keys or [ and ] switch to the neighbouring project
and quietly move the car to its lookout; during a timed run they are hidden so the run is never
thrown away by accident, and the header shows the paused clock instead. E, Escape
or Back to the road closes the card; driving stays paused while reading. On a phone the
card fills the left side with the navigation in a column on its right. Reduced-motion
preferences use a still view. The checkpoint survives reloads; the sheet's Restart button
and R restart there, with the summit as the fallback before the first lookout.

New run places the car in the summit circle before Rowte.io. The timer starts
as you cross the chequered start stripe downhill; Rowte is the first timed
checkpoint. Visit all nine projects in order, then cross the finish arch after
Highway to stop the clock and launch a short firework display. Each split shows your
elapsed time and the difference from your best completed descent, saved on this
device, with a star when the sector beats your best for it. Below the split, a pace
line compares you with the best medal still in reach. Reading,
the sheet and other pauses stop the clock; checkpoint restarts and recoveries keep
the elapsed time. Instant travel, including jumping to Rowte, ends the attempt.
New run returns to the start circle and arms a fresh timer. Results from the
older Rowte-to-Highway route are kept separate from this longer course. Each
descent finishes against medal times and a ghost replay of your best run, and the weather (snow up top,
fireflies and mist down low) can be switched off in Settings.

After the finish a receipt replaces the driving HUD and lists the total, the medal, every lookout split named by
project, the sector that cost the most, unread projects and a secret hint. New run
(Enter) starts again, Copy result copies the time, a split glyph string and a link
with `?vs=<time>`, and phones also get Share. Opening that link shows the time as
the timer's target. `?project=<id>` (for example `?project=okvpn`) opens the game
at that lookout with the project panel open. Receipt code lives in
`js/rally/features/receipt/`.

While driving, the HUD keeps to fixed zones: the wordmark top left, Projects, sound and
the résumé link top right, a status line at the bottom (run state, lookouts passed, a
progress strip with one dot per lookout, speed), and a timer with the latest split only
while a run is ready, running or finished. A pointer to the next lookout appears when the
car is well off the road or idle for a few seconds. Lookout passes and other messages show
one at a time in a slot at the top centre. The screen UI lives in `js/rally/ui/`.

The 840 × 980 map contains a roughly 2.5 km downhill course with a 300 metre descent.
Nine lookout stops run from the latest work, Rowte.io at the summit, to Highway
Logistic Group in the valley. Eight authored stages vary in width, length and
character: rocky ledges, hairpins, a narrow ridge, a quarry, a fast descent,
forest bends, a creek cut and an open valley. The Projects tab works before
starting and while driving; its numbered map markers also jump directly to projects. FaceStellar is a beauty salon;
Supplier Success is a business accelerator.

A continuous mountain stream crosses the course five times: three bridges and
two ramps with open water between takeoff and landing. Each bridge extends far
enough onto both banks for its full width to meet the road; rendering and physics
use the same deck boundaries. The riverbed, bridge decks
and ramps are separate surfaces. The car carries vertical momentum over crests
and cliffs, falls with short, heavy arcs and compresses its suspension on landing.
Small bumps are filtered over the wheelbase; climbing consumes speed and redirects
existing momentum upward, so steep banks cannot add free launch energy. Falling
into the stream produces droplets and foam rings before returning the car to its
last dry road position. Long falls away
from the course trigger a brief explosion and a return to the latest checkpoint;
real ramp launches have extra time and space to land safely. Top speed is about
104 km/h, with slightly firmer lateral grip to make slides easier to catch. Off-road driving
keeps almost all of the gravel pace, while static grip still holds a parked car
on slopes. The closer camera looks ahead along the direction of travel; labels
use crisp screen text independent of terrain texture resolution.
Explosion and splash sounds are synthesized locally and follow the Sound toggle.

The summit has a coffee stop, service canopy and parked rally cars. The finish
opens into a food court and a four-car parc fermé. Each project has its own small
props, from parcel lockers and bicycles to a demo stage and a beauty salon patio.
Flags, steam, rooftop fans and soft lights animate nearby; reduced-motion mode
keeps them still. The drive through both camps and all checkpoints stays clear.

Project content, including descriptions and project-specific roles, comes from
`resume.json`, revalidated on each game load. Go appears first in the technology
tags so it stays visible in the four-tag roadside previews. The map's visual identities and
coordinates, road stages and rocky terrain are in `js/rally/world/world.js`; terrain rendering is in
`js/rally/render/environment/terrain.js`, water and crossing meshes are in `js/rally/render/environment/water.js`,
car handling is in `js/rally/sim/physics.js`, and lookout interactions and camera
transitions are in `js/rally/sim/stops.js` and `js/rally/render/camera.js`.
Descent splits are in `js/rally/sim/timing.js`; fall recovery and its visual effect
are in `js/rally/sim/recovery.js` and `js/rally/render/effects.js`.
Camp scenery and animated project details are in `js/rally/render/environment/atmosphere.js`.
The import map in `rally.html` gives all game modules one shared release version;
bump its version and the boot/CSS URLs together when publishing changes to avoid
mixing cached modules from different releases.
No build step or package installation is needed. Three.js r180 is vendored in
`js/vendor/three/`, including its MIT license. Models, scenery, textures and audio
are generated locally; the résumé page does not load the 3D engine.

Run the physics, content coverage and persistence checks with:

```sh
node --test "js/rally/**/*.test.mjs"
```
