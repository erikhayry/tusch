Feature: Making a quick strip

  @REQ-583-1
  Scenario: "Quick strip" asks only for the source and the style
    When I open the "Create New Comic" page and choose "Quick strip"
    Then the form shows "Source URL (optional)", "Your story (optional)" and the comic style, with "Newspaper strip" chosen
    And it has no title, instructions, number of panels or image format field
    And it ends with "Needs an OpenAI key" and "Create comic"

  @REQ-583-2
  Scenario: One press makes the whole strip
    When I make a quick strip from the article "https://example.com/article"
    Then the "Creating comic…" dialog shows until its comic page opens
    And the comic page shows a title, characters and 3 or 4 panels, each with a portrait image and no landscape image
    And it has no cover image
    And my library lists it

  @REQ-583-3
  Scenario: A quick strip keeps the style I chose
    When I make a quick strip in the "Noir" style from a story
    Then its "Comic settings" show the "Noir" style and the "Portrait" image format

  @REQ-583-4
  Scenario: A panel image that can't be made doesn't lose the strip
    When I make a quick strip from a story and one panel's image can't be made
    Then its comic page opens with every panel, and that panel has no image
    And I see "Some panel images couldn't be made. Make them on the panel's page."

  @REQ-583-5
  Scenario: A quick strip that fails keeps what I typed
    When I make a quick strip from a story and the AI fails
    Then I see the error, no comic is made, and the form still has "Quick strip", my story and my style
