Feature: Choosing a comic style

  @REQ-481-1
  Scenario: The style cards stack one per row on a narrow screen
    When I open the "Create New Comic" page on a 320 px wide screen, then on a 767 px wide screen
    Then the twenty comic styles are shown one per row, in order, each as wide as the form
    And the page doesn't scroll sideways

  @REQ-306-2
  Scenario: The style cards sit three per row on a wide screen
    When I open the "Create New Comic" page on a 768 px wide screen, then on a 1280 px wide screen
    Then the twenty comic styles are shown in rows of 3, 3, 3, 3, 3, 3 and 2, each row filling the form's width

  @REQ-306-1
  Scenario: The comic style is a choice of twenty cards, with Anime chosen
    When I open the "Create New Comic" page
    Then it has a required "Comic style" choice of twenty cards, in this order: "Anime", "Classic Marvel", "Franco-Belgian", "Manga", "Noir", "Newspaper strip", "Watercolour storybook", "Webtoon", "Pop art", "Ukiyo-e", "Pencil sketch", "Linocut", "Engraving", "Pixel art", "Art nouveau", "Risograph", "Crayon drawing", "Graffiti", "Stained glass" and "Custom", each with its name and a one-line description
    And "Anime" is chosen, its card showing a checked radio and a border in the primary colour
    And the arrow keys move the choice, and Tab leaves the cards in one stop

  @REQ-344-1
  Scenario: Each preset style card shows a picture of the style
    When I open the "Create New Comic" page on a 320 px wide screen, then on a 1280 px wide screen
    Then each card but "Custom" shows its style's picture above its name, filling the card's width at 4:3, the same in light and dark
    And the pictures load lazily and a screen reader skips them, so each card's name is only its style's name

  @REQ-344-2
  Scenario: The Custom card shows an empty frame where the picture would be
    When I open the "Create New Comic" page
    Then the "Custom" card shows an empty bordered 4:3 frame instead of a picture, which a screen reader skips
    And its name lines up with "Stained glass"'s

  @REQ-485-1
  Scenario: Tabbing through the form on a phone never hides a control behind the "Create comic" bar
    When I open the "Create New Comic" page on a 320 px wide screen, then on a 390 px wide screen
    And I choose the "Custom" comic style
    And I Tab from "Back to comics" to "Create comic"
    Then each control I reach is fully in view and not covered by the bar with "Cancel" and "Create comic"
