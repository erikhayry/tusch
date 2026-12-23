Feature: The Library's banner and covers that flick through their panels

  @REQ-826-1
  Scenario: The banner shows the latest comic, filled with its cover while it has few pictures
    Given I made a comic from the article "https://example.com/article"
    When I open the Library on a 1280 px wide screen
    Then a banner named "Latest comic" shows the comic's title and "6 panels have no image yet"
    And the banner is filled with the comic's cover, hidden from screen readers
    And the banner has "Keep drawing" and "Read", each described by the comic's title

  @REQ-826-2
  Scenario: With four pictures the banner shows them as slanted panels
    Given I made a comic from the article "https://example.com/article"
    And its first 4 panels have an image
    When I open the Library on a 1280 px wide screen
    Then the banner shows 4 of the comic's pictures as slanted panels
    And the banner says "2 panels have no image yet"

  @REQ-826-3
  Scenario: "Keep drawing" opens the first panel with no image
    Given I made a comic from the article "https://example.com/article"
    And its first two panels have an image
    When I open the Library on a 1280 px wide screen
    And I press "Keep drawing" in the banner
    Then the editor opens with panel 3 selected

  @REQ-826-4
  Scenario: A comic with no pictures has no banner
    Given I wrote a comic myself titled "No pictures yet"
    When I open the Library on a 1280 px wide screen
    Then the Library lists the comic and has no banner

  @REQ-826-5
  Scenario: Tabbing to a tile fans its cover out and flicks through its panels
    Given I made a comic from the article "https://example.com/article"
    And its first two panels have an image
    When I open the Library on a 1280 px wide screen
    Then the comic's tile has loaded only its cover
    When I Tab to the comic's tile
    Then its cover flicks through its 2 panel pictures, one at a time
    And Read, Edit and the menu are on the tile as before

  @REQ-826-6
  Scenario: With reduced motion a fanned cover shows its first panel, still
    Given I made a comic from the article "https://example.com/article"
    And its first two panels have an image
    And my system asks for reduced motion
    When I open the Library on a 1280 px wide screen
    And I Tab to the comic's tile
    Then its cover shows its first panel picture and nothing moves

  @REQ-969-1
  Scenario: The banner shows the comic I changed last, not the one I made last
    Given I made two comics from the article "https://example.com/article"
    When I open the first of them and change its title to "Moon landing"
    And I open the Library on a 1280 px wide screen
    Then the banner is for the first comic and shows "Moon landing"

  @REQ-969-2
  Scenario: Comics saved before the time of a change was kept show the one made last
    Given I made two comics from the article "https://example.com/article"
    And my browser stores them as an earlier version of Tusch did, with no time of a change
    When I open the Library on a 1280 px wide screen
    Then the banner is for the second comic
