export const FEATURES = ["gamepad", "ghost", "weather", "tour", "photo", "stamps", "opener", "hints", "receipt"];

const ASSET_VERSION = new URL(import.meta.url).searchParams.get("v") || "";

function listParam(params, name) {
  const value = params.get(name);
  return value ? value.split(",") : null;
}

function addFeatureStyles(id) {
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = `css/rally/${id}.css?v=${ASSET_VERSION}`;
  document.head.append(link);
  return link;
}

function scopeGame(game, disposers) {
  const track = (dispose) => {
    disposers.push(dispose);
    return dispose;
  };
  const input = Object.create(game.input);
  input.bindAction = (...args) => track(game.input.bindAction(...args));
  input.addSource = (source) => track(game.input.addSource(source));
  return {
    ...game,
    input,
    events: { ...game.events, on: (type, handler) => track(game.events.on(type, handler)) },
    hud: {
      ...game.hud,
      mount(element, slot) {
        track(() => element.remove());
        return game.hud.mount(element, slot);
      },
    },
  };
}

export function disposeFeature(record) {
  for (const dispose of record.disposers) dispose();
  record.disposers.length = 0;
}

export async function loadFeatures(game, params) {
  const only = listParam(params, "only"),
    without = listParam(params, "without") || [];
  const ids = FEATURES.filter((id) => (!only || only.includes(id)) && !without.includes(id));
  const imports = await Promise.allSettled(ids.map((id) => import(`./${id}.js`)));
  const features = [];
  for (let i = 0; i < ids.length; i++) {
    const disposers = [];
    try {
      if (imports[i].status === "rejected") throw imports[i].reason;
      const module = imports[i].value;
      if (module.styles) {
        const link = addFeatureStyles(ids[i]);
        disposers.push(() => link.remove());
      }
      const feature = await module.default(scopeGame(game, disposers));
      if (feature) features.push({ id: ids[i], feature, disposers });
    } catch (error) {
      disposeFeature({ disposers });
      console.error(`Résumé Rally: feature "${ids[i]}" was skipped.`, error);
    }
  }
  return features;
}
