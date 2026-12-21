Feature: Making a quick strip

  @REQ-583-1
  Scenario: "Quick strip" asks only for the source and the style
    When I open the "Create New Comic" page and choose "Quick strip"
    Then the form shows the "Source" field and the comic style, with "Newspaper strip" chosen
    And it has no title, instructions, number of panels or image format field
    And it ends with "Create comic"

  @REQ-583-2
  Scenario: One press makes the whole strip
    When I make a quick strip from the article "https://example.com/article"
    Then the activity card says "Creating comic" until the strip opens in its workspace
    And the workspace shows a title, characters and 3 or 4 panels, each with a portrait image and no landscape image
    And it has no cover image
    And my library lists it

  @REQ-583-3
  Scenario: A quick strip keeps the style I chose
    When I make a quick strip in the "Noir" style from a story
    Then its Cover and settings show the "Noir" style and the "Portrait only" image format

  @REQ-583-4
  Scenario: A panel image that can't be made doesn't lose the strip
    When I make a quick strip from a story and one panel's image can't be made
    Then its workspace opens with every panel, and that panel has no image and is marked "Needs an image"
    And a banner lists the panels that need an image

  @REQ-583-5
  Scenario: A quick strip that fails keeps what I typed
    When I make a quick strip from a story and the AI fails
    Then I see the error, no comic is made, and the form still has "Quick strip", my story and my style
