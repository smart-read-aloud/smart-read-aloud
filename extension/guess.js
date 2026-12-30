// The sounds of a word that stands in no list, guessed from its letters (Sayso,
// huggingface.co/rednaSander/sayso, Apache 2.0; on the processor). ort: the engine the voice runs on; at: the
// address of a file of ours. Loaded only when the first such word comes
export async function guesser(ort, at) {
  const v = await (await fetch(at('sayso/g2p-vocab.json'))).json();
  const S = new Map((Array.isArray(v.src) ? v.src : Object.keys(v.src)).map((c, i) => [c, i]));
  const T = v.tgt;
  const B = T.indexOf('<bos>');
  const E = T.indexOf('<eos>');
  const open = async f => ort.InferenceSession.create(
      new Uint8Array(await (await fetch(at('sayso/' + f))).arrayBuffer()),
      {logSeverityLevel: 3, executionProviders: ['wasm']});
  const enc = await open('g2p-encoder.onnx');
  const dec = await open('g2p-decoder.onnx');
  const ints = a => new ort.Tensor('int64', BigInt64Array.from(a, BigInt), [1, a.length]);
  return async w => {
    const {mem} = await enc.run({
      src:
          ints([S.get('<us>'), ...[...w.toLowerCase()].filter(c => S.has(c)).slice(0, 31).map(c => S.get(c))])
    });
    const out = [B];
    while (out.length < v.max_tgt) {
      const l = (await dec.run({tgt: ints(out), mem})).logits.data;
      const last = l.subarray(l.length - T.length);
      let b = 0;
      for (let k = 1; k < T.length; k++)
        if (last[k] > last[b]) b = k;
      if (!b || b === B || b === E) break;
      out.push(b);
    }
    return out.slice(1).map(i => T[i]).join('');
  };
}
