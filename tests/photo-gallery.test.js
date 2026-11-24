import test from 'node:test';
import assert from 'node:assert/strict';
import { GALLERY_KEY, VISITED_KEY, loadGallery, addGalleryEntry, removeGalleryEntry, clearGallery, loadVisited, addVisited } from '../src/photo-gallery.js';

function fakeStorage() {
  const data = new Map();
  return { getItem: key => data.has(key) ? data.get(key) : null, setItem: (key, value) => data.set(key, value), removeItem: key => data.delete(key) };
}

test('取景册会保存缩略图并在上限内保留最新', () => {
  const storage = fakeStorage();
  assert.deepEqual(loadGallery(storage), []);
  addGalleryEntry({title: '江上', thumb: 'data:image/jpeg;base64,aaa'}, storage, 2);
  addGalleryEntry({title: '长桥春渡', thumb: 'data:image/jpeg;base64,bbb'}, storage, 2);
  addGalleryEntry({title: '飞泉入江', thumb: 'data:image/jpeg;base64,ccc'}, storage, 2);
  const list = loadGallery(storage);
  assert.equal(list.length, 2);
  assert.equal(list[0].title, '飞泉入江');
  assert.equal(list[1].title, '长桥春渡');
  assert.ok(storage.getItem(GALLERY_KEY).includes('飞泉入江'));
  assert.throws(() => addGalleryEntry({title: '无图'}, storage), TypeError);
  clearGallery(storage);
  assert.deepEqual(loadGallery(storage), []);
});

test('取景点打卡会去重并持久化', () => {
  const storage = fakeStorage();
  assert.deepEqual(loadVisited(storage), []);
  addVisited('bridge', storage);
  addVisited('bridge', storage);
  addVisited('bay', storage);
  assert.deepEqual(loadVisited(storage), ['bridge', 'bay']);
  assert.ok(storage.getItem(VISITED_KEY).includes('bay'));
  assert.throws(() => addVisited('', storage), TypeError);
});


test('取景册可以单张删除', () => {
  const storage = fakeStorage();
  addGalleryEntry({id: 'a', title: '江上', thumb: 'data:image/jpeg;base64,aaa'}, storage);
  addGalleryEntry({id: 'b', title: '长桥春渡', thumb: 'data:image/jpeg;base64,bbb'}, storage);
  const left = removeGalleryEntry('a', storage);
  assert.equal(left.length, 1);
  assert.equal(left[0].id, 'b');
  assert.deepEqual(loadGallery(storage).map(entry => entry.id), ['b']);
});

