Feature: Choosing a comic style

  @REQ-481-1
  Scenario: The style cards sit two per row on a narrow screen
    When I open the "Create New Comic" page on a 320 px wide screen, then on a 767 px wide screen
    Then the comic styles are shown two per row, in order
    And the page doesn't scroll sideways

  @REQ-306-2
  Scenario: The style cards sit three per row on a wide screen
    When I open the "Create New Comic" page on a 1280 px wide screen
    Then the comic styles are shown three per row, filling the style column

  @REQ-306-1
  Scenario: The comic style is a choice of cards, with Anime chosen
    When I open the "Create New Comic" page
    Then it has a required "Comic style" choice whose first cards are, in this order: "Anime", "Classic Marvel", "Franco-Belgian", "Manga", "Noir", "Newspaper strip", "Watercolour storybook", "Webtoon", "Pop art", "Ukiyo-e", "Pencil sketch", "Linocut", "Engraving", "Pixel art", "Art nouveau", "Risograph", "Crayon drawing", "Graffiti" and "Stained glass", each with its name and a one-line description
    And "Anime" is chosen, shown by more than colour
    And the arrow keys move the choice, and Tab leaves the cards in one stop

  @REQ-344-1
  Scenario: Each built-in style card shows a picture of the style
    When I open the "Create New Comic" page on a 320 px wide screen, then on a 1280 px wide screen
    Then each built-in style's card shows its picture above its name, filling the card's width at 4:3, the same in light and dark
    And the pictures load lazily and a screen reader skips them, so each card's name is only its style's name

  @REQ-485-1
  Scenario: Tabbing through New comic on a phone keeps each control in view
    When I open the "Create New Comic" page on a 320 px wide screen, then on a 390 px wide screen
    And I Tab from the first control to "Create comic"
    Then each control I reach is fully in view

  @REQ-344-2
  Scenario: The Custom card shows an empty frame where the picture would be
    When I open the "Create New Comic" page
    Then the "Custom" card shows an empty bordered 4:3 frame instead of a picture, which a screen reader skips
    And its name lines up with the names of the other cards in its row

  @REQ-1090-1
  Scenario Outline: The style cards can be read at every width
    When I open New comic on "<kind>" on a <width> px wide screen
    Then each style card shows its picture and its name, and no word is broken across lines
    And the page doesn't scroll sideways

    Examples:
      | kind        | width |
      | Full comic  | 768   |
      | Full comic  | 820   |
      | Full comic  | 1024  |
      | Kids comic  | 768   |
      | New episode | 768   |
