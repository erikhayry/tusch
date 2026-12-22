Feature: The comic on the canvas

  From 48em the whole comic is drawn in the middle: the cover, then every page with its panels
  in their layout, with their captions and speech in the comic's looks (#796). Choosing a panel
  selects it and shows it in the right panel. A phone keeps the stage.

  @REQ-796-1
  Scenario: The canvas shows the cover and every page
    Given I made a comic in "Portrait and landscape" format from the article "https://example.com/article"
    And I set page 1's layout to "2 side by side"
    When I open its comic page on a 1280 px wide screen
    Then the canvas shows the cover, then each page labelled with its name and layout
    And page 1 shows panel 1 and an empty slot side by side, with panel 1's captions and speech in the comic's looks

  @REQ-796-2
  Scenario: Selecting a panel on the canvas shows it in the right panel
    Given I made a comic from the article "https://example.com/article"
    When I open its comic page on a 1280 px wide screen and select panel 2 on the canvas
    Then panel 2 is outlined, the right panel shows panel 2, and the Pages list marks it as current
    When I reload the page
    Then panel 2 is still selected and in view

  @REQ-796-3
  Scenario: The cover or the empty canvas shows the comic
    Given I made a comic from the article "https://example.com/article"
    And I selected panel 2 on the canvas
    When I select the cover
    Then the right panel shows the cover's image actions and its settings

  @REQ-796-4
  Scenario: A page's address opens the canvas at that page
    Given I made a Pages comic with 3 panels from the article "https://example.com/article"
    When I open its page 3 by its address on a 1280 px wide screen
    Then the canvas shows page 3 in view

  @REQ-796-5
  Scenario: The keyboard reaches every page and panel, and brings it into view
    Given I made a Pages comic from the article "https://example.com/article"
    And I added panels until it has 16
    When I open its comic page on a 1280 px wide screen and Tab through the canvas
    Then I reach the cover, then each page and its panels in reading order, each in view with a visible focus ring
    And pressing Enter on a panel selects it

  @REQ-796-6
  Scenario: Choosing a panel in the Pages list brings it into view
    Given I made a comic from the article "https://example.com/article"
    And I added panels until it has 16
    When I choose panel 16 in the Pages list
    Then panel 16 is selected and in view on the canvas

  @REQ-298-1
  Scenario Outline: The right panel shows the panel's position above its heading
    Given I made a comic from the article "https://example.com/article"
    And I added an untitled panel before panel 1
    When I select panel <number>
    Then the right panel shows "Panel <number> of" the panel count above a heading that reads <heading>

    Examples:
      | number | heading   |
      | 1      | "Panel 1" |
      | 2      | its title |

  @REQ-298-2
  Scenario Outline: The right panel moves to the previous and next panel
    Given I made a comic from the article "https://example.com/article"
    When I select its <which> panel on a 1280 px wide screen
    Then <check>, and the canvas brings each into view

    Examples:
      | which  | check                                                                    |
      | second | "Next" selects panel 3, then "Previous" selects panel 2 and then panel 1 |
      | first  | "Previous" is shown and marked disabled, and "Next" works                |
      | last   | "Next" is shown and marked disabled, and "Previous" works                |

  @REQ-796-7
  Scenario: A long comic loads only the images near the view
    Given I made a comic from the article "https://example.com/article" and generated images until it has 100 panels with images
    When I open its comic page on a 1280 px wide screen
    Then only the images of the pages in view and next to it have loaded
    When I choose panel 100 in the Pages list
    Then its page's images load

  @REQ-902-2
  Scenario: Images far from the view show their blurred copy until they come into view
    Given I made a comic from the article "https://example.com/article" and generated images until it has 100 panels with images
    When I open its comic page on a 1280 px wide screen
    Then the pages far from the view show blurred small copies of their images, at the images' size
    And a screen reader hears each image's description once, as for the full image
    When I choose panel 100 in the Pages list
    Then its page's full images replace their blurred copies

  @REQ-902-4
  Scenario: With reduced motion the full image replaces the copy with no fade
    Given my system asks for reduced motion
    And I made a comic from the article "https://example.com/article" and generated images until it has 100 panels with images
    When I open its comic page on a 1280 px wide screen
    And I choose panel 100 in the Pages list
    Then its page's full images replace their blurred copies with no fade
