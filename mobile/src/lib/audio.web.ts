/** En el navegador solo existe la demo, con una entrevista inventada. */
export const fetchAudio = async (_callId: string): Promise<string | number> => require('../../assets/demo/entrevista.m4a');
export const dropAudio = () => {};
