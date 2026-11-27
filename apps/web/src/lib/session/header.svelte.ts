/**
 * What the page asks of the site header. A draft screen turns the links off so
 * nobody wanders away mid-auction.
 */
class HeaderState {
  hideNav = $state(false);
}

export const headerState = new HeaderState();
