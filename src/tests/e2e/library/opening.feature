Feature: The pages deal out when a comic opens

  @REQ-832-1
  Scenario: Opening a comic from its tile moves the cover onto the canvas and deals out the pages in view
    Given I made a Pages comic from the article "https://example.com/article"
    And I added panels until it has 16
    When I open the comic from its tile in the Library on a 1280 px wide screen
    Then the cover moves from where its tile showed it to its place on the canvas
    And the pages in view slide out from under it, one after another, and no other page moves
    And it all ends within a second

  @REQ-832-2
  Scenario: The editor can be used while the pages move
    Given I made a Pages comic from the article "https://example.com/article"
    When I open the comic from its tile in the Library on a 1280 px wide screen, with the motion slowed down
    Then I can select panel 1 while the pages still move

  @REQ-832-3
  Scenario: A comic opened by its address, or after a reload, is shown straight away
    Given I made a Pages comic from the article "https://example.com/article"
    When I open the comic by its address on a 1280 px wide screen
    Then the canvas shows the comic and nothing moved
    When I open the comic from its tile in the Library on a 1280 px wide screen
    And I reload the page
    Then the canvas shows the comic and nothing moved

  @REQ-832-4
  Scenario: With reduced motion the editor is shown straight away
    Given I made a Pages comic from the article "https://example.com/article"
    And my system asks for reduced motion
    When I open the comic from its tile in the Library on a 1280 px wide screen
    Then the canvas shows the comic and nothing moved

  @REQ-832-5
  Scenario: Reading a comic from its tile moves nothing in the editor later
    Given I made a Pages comic from the article "https://example.com/article"
    When I read the comic from its tile in the Library and go on to its editor by its address
    Then the canvas shows the comic and nothing moved
