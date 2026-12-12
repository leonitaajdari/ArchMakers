// Loads one GET endpoint and tracks loading / error / data for a screen.
// reload() fetches again, e.g. after an action or from a "Try again" button.
import { useCallback, useEffect, useState } from 'react';
import { api } from '../api/client.js';

export function useApiData(path) {
  const [state, setState] = useState({ loading: true, error: null, data: null });

  const load = useCallback(async () => {
    setState((previous) => ({ ...previous, loading: true, error: null }));
    try {
      const data = await api(path);
      setState({ loading: false, error: null, data });
    } catch (error) {
      setState({ loading: false, error, data: null });
    }
  }, [path]);

  useEffect(() => {
    load();
  }, [load]);

  return { ...state, reload: load };
}
