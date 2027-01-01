import { generate } from "./surveyLoader";
self.onmessage = ({ data }) => {
  self.postMessage(12);
  const pending: Promise<void>[] = [];
  void generate(data.base, data.enabled, (n) => self.postMessage(n), pending)
    .then((result) => {
      const transfer = Object.values(result)
        .filter((v) => ArrayBuffer.isView(v))
        .map((v) => (v as ArrayBufferView).buffer as ArrayBuffer);
      self.postMessage(result, { transfer });
    })
    .catch((error) => self.postMessage({ error: String(error) }))
    .finally(async () => {
      await Promise.allSettled(pending);
      self.close();
    });
};
