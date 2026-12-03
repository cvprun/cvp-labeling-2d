/** JSON 을 파일로 내려받는다. */
export function downloadJson(fileName: string, data: unknown) {
  const blob = new Blob([`${JSON.stringify(data, null, 2)}\n`], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.append(a);
  a.click();
  a.remove();
  // 내려받기가 시작된 뒤에 주소를 놓는다.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
