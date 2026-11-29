import { describe, it, expect } from 'vitest';
import { createServer } from 'node:http';
import { AddressInfo } from 'node:net';
import { createApi, createHandler, openDatabase } from './app.ts';

const body = {
  instructions: 'Até R$ 100',
  participants: [
    {id: 'a', name: 'Ana', wishlist: [{text: 'Livro', url: 'https://example.com'}]},
    {id: 'b', name: 'Bruno', hint: 'Gosta de café'},
    {id: 'c', name: 'Carla'},
  ],
  pairings: [
    {giverId: 'a', receiverId: 'b'},
    {giverId: 'b', receiverId: 'c'},
    {giverId: 'c', receiverId: 'a'},
  ],
};

describe('api', () => {
  it('creates an event and shows each participant only their own receiver', () => {
    const api = createApi(openDatabase(':memory:'));
    const {adminToken, participants} = api.createEvent(body);

    const tokenOf = (name: string) => participants.find(p => p.name === name)!.token;

    const ana = api.getParticipant(tokenOf('Ana'));
    expect(ana.me.name).toBe('Ana');
    expect(ana.receiver).toEqual({name: 'Bruno', hint: 'Gosta de café', wishlist: []});
    expect(ana.event.instructions).toBe('Até R$ 100');

    const carla = api.getParticipant(tokenOf('Carla'));
    expect(carla.receiver.wishlist).toEqual([{text: 'Livro', url: 'https://example.com'}]);

    const admin = api.getAdmin(adminToken);
    expect(admin.participants.map(p => p.name)).toEqual(['Ana', 'Bruno', 'Carla']);
    expect(JSON.stringify(admin)).not.toContain('receiver');
  });

  it('lets a participant update their wishlist, seen live by their giver', () => {
    const api = createApi(openDatabase(':memory:'));
    const {participants} = api.createEvent(body);
    const tokenOf = (name: string) => participants.find(p => p.name === name)!.token;

    api.updateParticipant(tokenOf('Bruno'), {hint: 'Tamanho M', wishlist: [{text: ' Camiseta ', price: 'R$ 50'}, {text: '  '}]});

    expect(api.getParticipant(tokenOf('Ana')).receiver).toEqual({
      name: 'Bruno',
      hint: 'Tamanho M',
      wishlist: [{text: 'Camiseta', price: 'R$ 50'}],
    });
  });

  it('rejects invalid pairings and unsafe links', () => {
    const api = createApi(openDatabase(':memory:'));

    expect(() => api.createEvent({...body, pairings: [
      {giverId: 'a', receiverId: 'b'},
      {giverId: 'b', receiverId: 'a'},
      {giverId: 'c', receiverId: 'a'},
    ]})).toThrow('invalid pairings');

    expect(() => api.createEvent({...body, pairings: [
      {giverId: 'a', receiverId: 'a'},
      {giverId: 'b', receiverId: 'c'},
      {giverId: 'c', receiverId: 'b'},
    ]})).toThrow('invalid pairings');

    const {participants} = api.createEvent(body);
    expect(() => api.updateParticipant(participants[0].token, {wishlist: [{text: 'x', url: 'javascript:alert(1)'}]})).toThrow('http');
  });

  it('serves the API over HTTP with proper status codes', async () => {
    const server = createServer(createHandler(openDatabase(':memory:')));
    await new Promise<void>(resolve => server.listen(0, resolve));
    const base = `http://localhost:${(server.address() as AddressInfo).port}`;

    try {
      const created = await fetch(`${base}/api/events`, {method: 'POST', body: JSON.stringify(body)});
      expect(created.status).toBe(201);
      const {participants} = await created.json();

      const update = await fetch(`${base}/api/participants/${participants[0].token}`, {method: 'PUT', body: JSON.stringify({wishlist: [{text: 'Meias'}]})});
      expect(update.status).toBe(200);
      expect(update.headers.get('referrer-policy')).toBe('no-referrer');

      expect((await fetch(`${base}/api/participants/nope`)).status).toBe(404);
      expect((await fetch(`${base}/api/events`, {method: 'POST', body: '{'})).status).toBe(400);
    } finally {
      server.close();
    }
  });
});
