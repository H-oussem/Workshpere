import api from './api';

export async function uploadFile(file) {
  const formData = new FormData();
  formData.append('file', file);

  const { data } = await api.post('/api/uploads', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });

  return data.data;
}
