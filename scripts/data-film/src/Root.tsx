import { Composition } from 'remotion';
import { NinetyDays, NINETY_DAYS_FRAMES } from './NinetyDays';
import { Wednesdays, WEDNESDAYS_FRAMES } from './Wednesdays';
import { Notes, NOTES_FRAMES } from './Notes';
import { Pairs, PAIRS_FRAMES } from './Pairs';
import { Month, MONTH_FRAMES } from './Month';
import { BigNumber, NUMBER_FRAMES } from './Number';
import { Paper, PAPER_FRAMES } from './Paper';
import { BoardFilm, BOARD_FRAMES } from './BoardFilm';
import { CheckIn, CHECK_IN_FRAMES } from './CheckIn';
import { HeroLoop, HERO_LOOP_FRAMES, HERO_W, HERO_H } from './HeroLoop';
import boards from './boards.generated.json';
import recording from './checkin.generated.json';

// Story format: 1080 x 1920 at 30fps, with 250px kept clear top and bottom.
const story = { fps: 30, width: 1080, height: 1920 };

export const Root = () => (
  <>
    <Composition id="NinetyDays" component={NinetyDays} durationInFrames={NINETY_DAYS_FRAMES} {...story} />
    <Composition id="Wednesdays" component={Wednesdays} durationInFrames={WEDNESDAYS_FRAMES} {...story} />
    <Composition id="Notes" component={Notes} durationInFrames={NOTES_FRAMES} {...story} />
    <Composition id="Pairs" component={Pairs} durationInFrames={PAIRS_FRAMES} {...story} />
    <Composition id="Month" component={Month} durationInFrames={MONTH_FRAMES} {...story} />
    <Composition id="Number" component={BigNumber} durationInFrames={NUMBER_FRAMES} {...story} />
    <Composition id="Paper" component={Paper} durationInFrames={PAPER_FRAMES} {...story} />
    {/* The app itself, recorded. Only there once record-checkin.mjs has run. */}
    {recording.frames.length > 0 && <Composition id="CheckIn" component={CheckIn} durationInFrames={CHECK_IN_FRAMES} {...story} />}
    {/* The same recording, screen only, for the phone in symetric.app's hero. */}
    {recording.frames.length > 0 && <Composition id="HeroLoop" component={HeroLoop} durationInFrames={HERO_LOOP_FRAMES} fps={30} width={HERO_W} height={HERO_H} />}
    {/* One film per artboard on the canvas page prepare-boards.mjs read. */}
    {boards.boards.map((b) => (
      <Composition key={b.id} id={b.id} component={BoardFilm} durationInFrames={BOARD_FRAMES} {...story} defaultProps={{ html: b.html, boardWidth: b.width, boardHeight: b.height }} />
    ))}
  </>
);
