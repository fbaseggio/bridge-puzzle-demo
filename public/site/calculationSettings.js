// Shared by the settings form and calculation callers, including non-DOM workers.
export const CALCULATION_PATIENCE_KEY = 'deepsqueeze.calculationPatience.v1';
export const DEFENSE_DDS_POLICY_KEY = 'deepsqueeze.defenseDdsPolicy.v1';

export function normalizeCalculationSettings(value) {
  const choice = value?.calculationPatience;
  const calculationPatience = ['normal', 'extended', 'patient'].includes(choice) ? choice : 'patient';
  const policy = value?.defenseDdsPolicy;
  return {
    calculationPatience,
    ddsLoadingAllowance: calculationPatience,
    allowMoreAnalysisTime: calculationPatience !== 'normal',
    defenseDdsPolicy: ['required', 'fallback-on-timeout', 'off'].includes(policy) ? policy : 'required',
  };
}

export function readCalculationSettings(storage) {
  if (storage === undefined) {
    try { storage = globalThis.window?.localStorage; } catch { /* Storage can be disabled. */ }
  }
  function read(key) {
    try { return JSON.parse(storage?.getItem(key) ?? 'null'); } catch { return null; }
  }
  return normalizeCalculationSettings({
    calculationPatience: read(CALCULATION_PATIENCE_KEY),
    defenseDdsPolicy: read(DEFENSE_DDS_POLICY_KEY),
  });
}

export function watchCalculationSettings(onChange) {
  const custom = event => { if (event.detail) onChange(normalizeCalculationSettings(event.detail)); };
  const storage = event => {
    if (event.key === null || event.key === CALCULATION_PATIENCE_KEY || event.key === DEFENSE_DDS_POLICY_KEY)
      onChange(readCalculationSettings());
  };
  window.addEventListener('deepsqueeze:preferenceschange', custom);
  window.addEventListener('storage', storage);
  return () => {
    window.removeEventListener('deepsqueeze:preferenceschange', custom);
    window.removeEventListener('storage', storage);
  };
}

// Own the policy transition and the entire asynchronous decision to accept a reply.
export function createDefensePolicy(initialPolicy) {
  let current = {policy: initialPolicy, revision: 0};
  function check(revision, requestedPolicy) {
    if (revision !== current.revision || (requestedPolicy ?? 'required') !== current.policy)
      throw Error('Defense DDS policy changed during consultation.');
  }
  return {
    get current() { return current; },
    change(policy) {
      if (policy === current.policy) return;
      current = {policy, revision: current.revision + 1};
      return current;
    },
    check,
    async consult(revision, requestedPolicy, perform, accept) {
      check(revision, requestedPolicy);
      const reply = await perform();
      check(revision, requestedPolicy);
      accept(reply);
    }
  };
}
