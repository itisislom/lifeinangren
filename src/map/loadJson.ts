export async function loadJson(path: string): Promise<unknown> {
  const response = await fetch(`${import.meta.env.BASE_URL}${path}`);
  if (!response.ok) throw new Error(`Файл ${path} не загрузился (HTTP ${response.status})`);
  const text = await response.text();
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new Error(`Файл ${path} не найден или повреждён`);
  }
}
