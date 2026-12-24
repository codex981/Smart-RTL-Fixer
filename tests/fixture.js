const box = document.querySelector('article');
for (const id of ['fields','marks']) {
  document.getElementById(id).onclick = async () => {
    const {count, failures} = await verifyEditors(id === 'marks');
    document.getElementById('fields-result').value = (count - failures.length) + '/' + count +
      (failures.length ? ' • ' + failures.join(', ') : ' ✓');
  };
}
for (const mode of ['smart', 'deep']) {
  document.getElementById('matrix-' + mode).onclick = async () => {
    const output = document.getElementById('matrix-result');
    output.value = 'Running…';
    const { count, failed } = await verifyMatrix(mode);
    output.value = (count - failed.length) + '/' + count +
      (failed.length ? ' • cases ' + failed.map(row => row[0]).join(', ') : ' ✓');
  };
  document.getElementById('context-' + mode).onclick = async () => {
    const { count, failures } = await verifyContext(mode);
    document.getElementById('context-result').value = (count - failures.length) + '/' + count +
      (failures.length ? ' • ' + failures.join(', ') : ' ✓');
  };
}
document.getElementById('verify').onclick = async () => {
  const { count, failures } = await verifyParagraphs();
  document.getElementById('result').value = (count - failures.length) + '/' + count +
    (failures.length ? ' • ' + failures.join(', ') : ' ✓');
};
document.getElementById('append').onclick = () => {
  const paragraph = document.createElement('p');
  paragraph.textContent = 'هذه فقرة عربية جديدة 123 hello';
  box.append(paragraph);
};
document.getElementById('measure').onclick = () => {
  const durations = [];
  for (let iteration = 0; iteration < 6; iteration++) {
    box.replaceChildren();
    void box.offsetHeight;
    const start = performance.now();
    const fragment = document.createDocumentFragment();
    for (let k = 0; k < 1000; k++) {
      const p = document.createElement('p');
      p.textContent = 'مرحبًا بكم في عالم النصوص 123 hello world ' + k;
      fragment.append(p);
    }
    box.append(fragment);
    void box.offsetHeight;
    if (iteration) durations.push(performance.now() - start);
  }
  box.replaceChildren();
  durations.sort((a, b) => a - b);
  document.getElementById('timing').value = 'Median of 5 runs • ' + durations[2].toFixed(1) + ' ms';
};
