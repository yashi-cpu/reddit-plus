import axios from 'axios';
import { useEffect, useState } from 'react';

const api = axios.create({ baseURL: '/api' });

// attach the demo user id to every request
api.interceptors.request.use((cfg) => {
  const uid = localStorage.getItem('uid');
  if (uid) cfg.headers['x-user-id'] = uid;
  return cfg;
});
// surface the server's JSON error message
api.interceptors.response.use((r) => r, (e) => {
  e.message = e.response?.data?.error || e.message;
  return Promise.reject(e);
});
export default api;

// GET helper hook: { data, loading, error, reload }
export function useFetch(url) {
  const [s, setS] = useState({ data: null, loading: true, error: '' });
  const [n, setN] = useState(0);
  useEffect(() => {
    let off = false;
    setS((x) => ({ ...x, loading: true, error: '' }));
    api.get(url)
      .then(({ data }) => !off && setS({ data, loading: false, error: '' }))
      .catch((e) => !off && setS({ data: null, loading: false, error: e.message }));
    return () => { off = true; };
  }, [url, n]);
  return { ...s, reload: () => setN((x) => x + 1) };
}
