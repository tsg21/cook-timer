async function check(res: Response): Promise<Response> {
  if (!res.ok) throw new Error((await res.text()) || `${res.status} ${res.statusText}`);
  return res;
}

export async function listPlans(): Promise<string[]> {
  return (await check(await fetch('/api/plans'))).json();
}

export async function loadPlanText(name: string): Promise<string> {
  return (await check(await fetch(`/api/plans/${encodeURIComponent(name)}`))).text();
}

export async function savePlanText(name: string, text: string): Promise<void> {
  await check(
    await fetch(`/api/plans/${encodeURIComponent(name)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'text/yaml' },
      body: text,
    }),
  );
}
