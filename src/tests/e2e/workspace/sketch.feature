Feature: A sketch instead of an empty panel

  @REQ-830-1
  Scenario: A panel with no image shows a sketch, the start of its scene and "Draw"
    Given I made a comic from the article "https://example.com/article"
    When I open the comic on the canvas
    Then every panel shows a sketch, with its scene in three lines at most
    And every panel has a "Draw" button over its sketch

  @REQ-830-2
  Scenario: How many characters a panel has decides its sketch, and it keeps it
    Given I made a comic from the article "https://example.com/article"
    When I open the comic on the canvas
    Then a panel where nobody speaks sketches a place, one speaker a person, and more people together
    When I reload the page
    Then every panel has the sketch it had

  @REQ-830-3
  Scenario: "Draw" on a sketch draws that panel
    Given I made a comic from the article "https://example.com/article"
    When I open the comic on the canvas
    And I press "Draw" on panel 2's sketch
    Then panel 2 is selected and its box opens, with focus in "What should change?"

  @REQ-830-4
  Scenario: A screen reader hears that the panel has no image, and not the sketch
    Given I made a comic from the article "https://example.com/article"
    When I open the comic on the canvas
    Then panel 2's sketch and scene are hidden from screen readers
    And its button is named "Draw panel 2, which has no image yet"

  @REQ-830-5
  Scenario: A panel with an image has no sketch
    Given I made a comic from the article "https://example.com/article"
    And I generated an image for panel 1
    When I open the comic on the canvas
    Then panel 1 shows its image, with no sketch and no "Draw" over it
    And panel 2 still shows its sketch

  @REQ-830-6
  Scenario: The Reader shows no sketch
    Given I made a comic from the article "https://example.com/article"
    When I read the comic on a landscape screen
    Then no panel shows a sketch
