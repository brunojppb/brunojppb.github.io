import { describe, expect, it } from 'vitest';
import { callText, FIRST_RENDERS, renderText, verdictText } from '../../src/lib/explainers/click-away-scene';
import {
  bubblePath,
  FIRST_RENDER,
  inModal,
  openModal,
  renderParent,
  tapOutside,
  type Box,
  type Renders,
} from '../../src/lib/explainers/click-away-sim';
import TRACES from './fixtures/click-away-react.json';

const STEPS: Record<string, (s: Renders) => Renders> = {
  render: renderParent,
  open: openModal,
  outside: tapOutside,
  inside: (s) => s,
};

describe('the click-away model', () => {
  // The fixture is what both versions of the code in the post did in React 19, in Chromium and in WebKit.
  it.each(TRACES.map((trace, i) => ({ i, trace })))('renders and calls onClose like React, trace $i', ({ trace }) => {
    let state = FIRST_RENDER;
    for (const { action, renders, open, listeners, first, hook } of trace) {
      const called = action === 'outside' && state.open;
      expect([first, hook]).toEqual(called ? [state.first, state.hook] : [null, null]);
      state = STEPS[action](state);
      expect([state.count, state.open, Number(state.open)]).toEqual([renders, open, listeners]);
    }
  });

  it('bubbles from the target through every parent to document', () => {
    expect(bubblePath('ok')).toEqual(['ok', 'footer', 'modal', 'overlay', 'document']);
    expect(bubblePath('overlay')).toEqual(['overlay', 'document']);
  });

  it('finds only the overlay outside the modal', () => {
    const boxes: Box[] = ['overlay', 'modal', 'header', 'body', 'footer', 'ok'];
    expect(boxes.filter((box) => !inModal(box))).toEqual(['overlay']);
  });
});

describe('the click-away messages', () => {
  it('says if the listener calls onClose', () => {
    expect(verdictText('modal')).toContain('stays open');
    expect(verdictText('overlay')).toContain('onClose() closes it');
  });

  it('starts with a difference between the versions', () => {
    expect(callText(FIRST_RENDERS)).toContain('called the old onClose #1. The hook called #3');
  });

  it('claims no difference when both versions call the same onClose', () => {
    expect(callText(openModal(tapOutside(FIRST_RENDERS)))).toContain('Both called the current onClose #5');
  });

  it('does not say that a closed modal stores a callback', () => {
    expect(renderText(renderParent(tapOutside(FIRST_RENDERS)))).toContain('nothing holds an onClose');
  });
});
