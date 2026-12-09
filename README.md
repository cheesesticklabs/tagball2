# Tagball: Learning Through Rewards — cleanliness revision

Deploy all files in this directory to your static host, or run `npm start` locally. Open index.html through the local server; training uses a web worker. A separate self-contained HTML preview is available for offline use.

- Do Now opens with a stationary room. Click Watch demo to start a scripted animated example (not a trained AI), or Play it yourself to skip directly to a randomized room. Replay is available. The manual activity displays battery, dirt left, dirt cleaned and broken plants rather than reward points.
- Each move consumes one battery unit. A broken pot scatters soil into all adjacent in-bounds squares, including diagonals. Overlapping spilled soil does not stack; original dirt and spilled soil may coexist. Both count as dirt cleaned when removed. Broken pot graphics persist.
- AI Roomba experiments share a layout and retain explicit reward points. The careful-cleaning penalty is −50; the second experiment defaults to zero penalty. In eight equivalent layouts, the default careful model cleaned 3 patches and broke no plants, while the zero-penalty model cleaned 18 patches and broke both plants.
- All ten pages are freely navigable. Blue interface with green Continue buttons. Tagball playback and gameplay remain available.
- New save key because the underlying state has changed. Prior work is not deleted but is not loaded.

## Tests
`npm test` checks learning engines, scatter counts, battery and scoring. `python tests/browser.py` exercises the UI with Chromium, inline resources, real blob workers and a storage shim. Test live deployment and Chromebook storage separately.

## Reward rules and Q-values revision
All seven Tagball rewards are visible as non-editable cards on the baseline. Experiment 1 allows one selected rule to differ from the baseline; switching the selected rule resets the old change. Experiment 2 allows any combination of seven rewards. Comparison tables include all seven rules. Completed training snapshots label actual learned Q-values separately from designer-set reward points. This revision retains the previous save key and existing student responses; older models without a stored Q-value snapshot can still be replayed.

## Incremental Q-learning experiment
The lesson now has 12 freely navigable pages. Experiment 3 uses a fixed starting scenario (seed 29), the original reward rules, and a single Q-learning model trained in three consecutive 100-round batches. Watch or step through each replay to completion before the next batch becomes available. The history table retains Q-values for the same starting situation and each replay outcome. Reloading restores the model deterministically from its saved round count; written answers and checkpoints are stored locally. The selected practice scenario illustrates learning rather than proving general performance. Comparison/reflection precedes Beat Your Bot, followed by final reflection and exit ticket. Written questions are part of the assignment, but do not block navigation. The report includes checkpoints and reflections.

Layout update: the experiment settings and results panels are stacked; each results board has adjacent live statistics on desktop/Chromebook widths. Trained Roomba replays always consume the full 24-step battery; old shorter cached training results must be retrained (written answers remain saved). Tagball replays remain evaluation-only. Q-values are only displayed for completed training checkpoints, never for individual replay moves. Page 8 appends one fixed starting-board snapshot at each 100-round checkpoint; earlier rows remain visible.

Final reflection adds two applied reward-design questions (familiar AI/program and real game/sport). Both ask students to identify the actual goal, assign at least three numeric rewards, and explain their weighting. Both are autosaved and included in the downloaded assignment. Existing saved answers are retained.

## Review fixes

- Incomplete or malformed saved data no longer prevents startup. Available written answers are retained, missing experiment defaults are restored, and page numbers are bounded after migration. The save key is unchanged.
- Boards and their legends share one layout column, keeping live statistics alongside the board at desktop widths.
- The worker test now exercises the shipped message protocol, training progress, incremental restoration, error responses and Roomba training. Test timeouts prevent unfinished asynchronous checks from silently passing.
- Added startup, migration, all-page rendering, blocked-storage and assignment-export regression checks to `npm test`.
- Updated the optional Python browser test for all 13 pages, Experiment 4 and the fixed Q-value snapshots. Set `CHROMIUM_PATH` if using a system browser; otherwise install Playwright Chromium with `python -m playwright install chromium`.
