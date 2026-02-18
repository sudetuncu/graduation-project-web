document.addEventListener('DOMContentLoaded', async () => {
  const tableBody = document.querySelector('#status-table tbody');
  try {
    const res = await fetch('/api/admin/robot-status', { credentials: 'include' });
    if (!res.ok) throw new Error('Yetkisiz veya sunucu hatası');
    const data = await res.json();
    if (!data.ok) throw new Error('Veri alınamadı');
    tableBody.innerHTML = '';
    data.events.forEach(ev => {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td>${ev.id}</td>
        <td>${ev.delivery_id}</td>
        <td>${ev.event_type}</td>
        <td><pre>${JSON.stringify(ev.event_data, null, 2)}</pre></td>
        <td>${ev.created_at}</td>
      `;
      tableBody.appendChild(tr);
    });
  } catch (err) {
    tableBody.innerHTML = `<tr><td colspan="5">${err.message}</td></tr>`;
  }
});
