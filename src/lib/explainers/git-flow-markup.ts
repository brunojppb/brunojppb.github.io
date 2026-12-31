import { actionText, FIRST_REPO, FIRST_TEXT, GRAPH_HEIGHT, graphMarkup, KINDS, LANES, OVERVIEW, yOf } from './git-flow-scene';
import { tally } from './git-flow-sim';
import { button, shell } from './shell';

/** The first frame shows a complete cycle. The post is in Portuguese, and so is its figure. */
export function gitFlow(): string {
  const { live, waiting, missing } = tally(FIRST_REPO);
  const lanes = LANES.map(
    (lane) =>
      `<span data-lane="${lane}" data-open="${FIRST_REPO.heads[lane] !== undefined}" style="top:${yOf(lane)}px">${lane}</span>`
  ).join('');
  return shell({
    title: 'GIT FLOW',
    clock: `PRODUÇÃO ${FIRST_REPO.version}`,
    label:
      'Grafo de commits. Uma feature sai de develop e volta para develop. Uma release sai de develop e entra em master e em develop. Um hotfix sai de master e entra em master e em develop.',
    stage: `<div class="explain-command" data-part="command"><div>${OVERVIEW}</div></div>
<div class="explain-graph" style="height:${GRAPH_HEIGHT}px"><div class="explain-lanes">${lanes}</div><div class="explain-commits explain-map"><div aria-hidden="true" data-part="graph">${graphMarkup(FIRST_REPO)}</div><div aria-hidden="true" data-part="packets"></div></div></div>
<div class="explain-check" style="--names:33.5ch"><span>Features em produção</span><span data-part="live">${live}</span><span>Features à espera de release</span><span data-part="waiting">${waiting}</span><span>Hotfixes lançados fora de develop</span><span data-part="missing">${missing}</span></div>`,
    status: FIRST_TEXT,
    controls: KINDS.map((kind) => button(kind, actionText(FIRST_REPO, kind), kind === 'feature' ? 'main' : 'plain')).join('') + button('restart', 'RECOMEÇAR'),
    caption:
      'O tempo vai da esquerda para a direita. Cada quadrado é um commit, e um quadrado cheio é um merge. Crie uma branch, veja de onde ela sai, e depois faça o merge. Experimente criar um hotfix com uma release aberta: a correção muda de destino. Aqui cada branch de suporte tem só um commit, e pull, push e branch -d ficam de fora.',
  });
}
