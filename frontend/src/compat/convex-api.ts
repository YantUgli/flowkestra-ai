/* eslint-disable @typescript-eslint/no-explicit-any */
function makeRpcProxy(segments: string[] = []): any {
  const target = () => undefined;
  return new Proxy(target, {
    get(_t, prop) {
      if (prop === "__rpc") {
        if (segments.length >= 2) {
          const fn = segments[segments.length - 1];
          const mod = segments.slice(0, -1).join("/");
          return `${mod}:${fn}`;
        }
        return segments.join(":");
      }
      if (prop === "then" || typeof prop === "symbol") {
        return undefined;
      }
      return makeRpcProxy([...segments, String(prop)]);
    },
  });
}

export const api: any = makeRpcProxy([]);
export const internal: any = makeRpcProxy([]);
export const components: any = makeRpcProxy([]);
