gopeed.events.onStart(() => {
  throw new MessageError('intentional start failure');
});
