export function createEvents() {
  const handlersByType = new Map();
  return {
    on(type, handler) {
      let handlers = handlersByType.get(type);
      if (!handlers) handlersByType.set(type, (handlers = new Set()));
      handlers.add(handler);
      return () => handlers.delete(handler);
    },
    emit(type, payload) {
      const handlers = handlersByType.get(type);
      if (!handlers) return;
      for (const handler of handlers) {
        try {
          handler(payload);
        } catch (error) {
          console.error(`Résumé Rally: "${type}" handler failed.`, error);
        }
      }
    },
  };
}
