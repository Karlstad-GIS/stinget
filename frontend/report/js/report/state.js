export const params = new URLSearchParams(window.location.search);
export const setParams = (search) => {
  [...params.keys()].forEach(k => params.delete(k));
  new URLSearchParams(search).forEach((v, k) => params.append(k, v));
};
export const state = { fastighet: null, entityId: null, token: null };
